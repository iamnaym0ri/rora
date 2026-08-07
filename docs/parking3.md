Variant Layer — Reader Design Studio Reconciliation, Production Integration & Canary-Ready Certification

Execution key: variant_layer_reader_design_studio_reconciliation_integration_certificationExecutor: Codex 5.6 SolExecution style: one continuous execution with three internal passes, not three new project phasesRecipe: editorial_journal.reader v1Goal: finish every source-side and fixture-side task required for the finalized Reader recipe to be ingested, previewed, controlled, validated, applied, persisted and reloaded through the existing global Design Studio, leaving one real Reader canary binding + live certification as the next activation step.Production mutation: forbidden in this execution unless the owner separately and explicitly authorizes it. Do not bind, mass-bind, seal, rotate, deploy, push, or apply migrations merely because this brief mentions them.

0. Fresh-context orientation

This brief is intentionally self-contained. Treat the repository as the final authority for exact paths and identifiers, but begin with the following project truth so that the execution does not reconstruct months of context from scratch.

Rora's Variant Layer already has a working global Design Studio. Channel Hub is the first production-shaped recipe integration and proves the end-to-end architecture: exact frozen Shape Contract eligibility, recipe-specific presentation metadata, preview/control registries, Config Core-backed presentation overrides, server dry-run/Apply authority, CAS/idempotency, Command launch, semantic runtime projection, binding lifecycle, and production isolation.

Reader has now completed its large logical and UI/UX stabilization work. This execution is not another Reader redesign. It reconciles the final shipped Reader presentation against its already-authored Design Studio contract and completes the integration so the existing Studio can understand Reader exactly as it understands an eligible Channel Hub contract.

The latest accepted Reader successor is expected to be the frozen D-040 contract with digest:

sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25

Its predecessor is expected to remain independently valid at:

sha256:f2247ed40010bdde540b20ea1904167a672c802b67dfa4ee00533989cd244ed9

These hashes are orientation facts, not permission to trust prose over source. Recompute them through the repository's canonical hash authority before making any integration decision.

The final Reader contract is expected to expose exactly 12 owner-approved presentation coordinates across seven surfaces:

Surface

Expected coordinate

reader_shell

interfaceFontFamily

reader_shell

readerBackground

top_mast

mastBackground

top_mast

verseTitleColor

archive_identity

displayNameColor

archive_identity

displayNameFontFamily

archive_identity

displayNameScale

topic_rail

railBackground

curator_card

cardBackground

curator_card

curatorNameFontFamily

works

workTitleFontFamily

discussion

discussionBackground

The repository is expected to contain six Reader recipe presets and Reader-specific preview/token-projection work from the predecessor implementation. Do not recreate these blindly. Find them, verify them, and reuse them if they remain correct.

Recent Reader work also added direct work-file upload through Resource Core. The frontend now recognizes Resource Core's canonical viewer.canManage capability while retaining compatibility with the earlier viewerCanManage projection. This is a Resource/runtime capability compatibility correction, not a Reader Shape Contract coordinate and not a Design Studio property. Direct work-file upload, metadata.reader.resourceIds, file presentation, Reader subaccounts, saved works, presence, notes, discussions, favourites, paging, Focus mode, setup logic, and curator content remain product/content behavior and are not to be smuggled into presentation mutability.

Two Sol-authored Reader/participation migrations were previously reported as release prerequisites:

2026-08-06_self_verse_membership_identity_authority.sql

2026-08-06_reader_discussion_authority.sql

The owner may apply them independently while this work proceeds. This executor must not apply them unless separately authorized. Their live deployment state is not evidence for or against the correctness of the Design Studio integration.

1. Binding architectural rules

The following rules are non-negotiable.

Shape Contract is capability authority. Studio controls, preview surfaces, scope and property mutability come from the exact eligible contract. Do not build a Reader-specific hand-authored settings form that bypasses contract ingestion.

Config Core remains the durable owner of Verse presentation overrides. Reader UI/profile/content storage must not become a second presentation writer.

Recipe presentation stays semantic. Persist contract values, not CSS selectors, arbitrary CSS strings, class names, DOM paths or component-local implementation details.

Reader content is not presentation mutability. Work bodies, files, topics, discussion content, subaccount fields, notes, saved works, favourites, references and Resource IDs remain outside Design Studio.

Frozen contracts are immutable. If the current D-040 contract still truthfully describes the final Reader, preserve it byte-for-byte/data-for-data and preserve its digest. If a genuine normative mismatch exists, create a versioned successor. Never repair a frozen contract in place.

The global Studio stays recipe-agnostic. Reader may provide recipe-owned descriptors, preview primitives, token projection and compatible catalog data. Do not fork the Studio UI or persistence controller for Reader.

No production binding in this execution. Source can become registry-ready; no real instance is stamped or sealed here.

No client authority. Browser role labels, recipe names, contract hashes or snapshot values never grant Studio access. Exact binding + server eligibility remain authoritative.

No new arbitrary dynamic imports. Preview/control loading continues through literal, reviewed registry mappings.

Production bundle isolation remains mandatory. Synthetic fixtures, probes and browser harness identities cannot leak into the entry bundle.

2. New global requirement — automatic Verse refresh after Apply

This requirement is part of this execution and is not Reader-specific.

Today, an owner may have to refresh the Verse manually after a successful Design Studio Apply to see the newly persisted presentation in the real recipe runtime. That is no longer acceptable.

After the server confirms a Design Studio Apply as accepted or replay-safe success, the current Verse must refresh automatically and immediately so the owner lands back in the same Verse route with the newly committed presentation applied.

Required semantics

Trigger only after authoritative Apply success. Never refresh on local preview, dry-run, review, validation failure, network failure, rate limit, dependency failure, conflict or rejected Apply.

A replay response representing an already-accepted identical Apply is success and must converge to the refreshed Verse too.

Refresh exactly once per successful Apply attempt. No loop, repeated navigation, timer race or duplicate invalidation.

Preserve the current Verse and intended route/deep-link semantics. Do not send the owner to a generic landing page.

Use the repository's canonical Verse/navigation refresh authority if it provides the same authoritative result as a manual page refresh. If full navigation reload is the established safe authority, use it deliberately. Do not invent a Reader-only refresh mechanism.

The refresh must occur after the server commit is known successful. It must never race the Config Core mutation.

Existing Config Core invalidation/realtime behavior remains intact. The new refresh is a UX convergence step, not a second persistence or invalidation authority.

Do not clear a failed local draft. Existing failure/conflict semantics remain unchanged.

Fixture-only Studio environments with no persistence authority must remain non-mutating and must not suddenly reload as if an Apply succeeded.

This behavior must work for Channel Hub as a regression proof as well as Reader; implement it at the common successful-Apply/Studio-host boundary unless repository truth demonstrates a stronger existing generic boundary.

Accessibility/focus semantics after the reload are those of a normal Verse navigation. There is no requirement to restore focus into a Studio that has completed and reloaded away.

Required proof

At minimum prove:

accepted Apply → one refresh/navigation;

replayed accepted Apply → one refresh/navigation;

dry-run → zero refresh;

rejected Apply → zero refresh;

conflict → zero refresh;

network/offline failure → zero refresh and draft preserved;

duplicate submit/idempotency replay cannot create multiple reload loops;

the refreshed route is the same Verse/deep-link family;

Channel Hub remains healthy under the generic behavior;

isolated fixture Studio remains dormant/non-persistent.

3. Mandatory source recon before editing

Read source completely enough to establish the actual topology before touching code. At minimum inspect:

Variant Layer / decisions

repository AGENTS.md files governing touched paths;

docs/variant-layer-docs/variantContext.md;

the current Variant Layer blueprint;

docs/variant-layer/DECISIONS.md through EOF;

the Design Studio DS-R0 → DS-R5/closure reports actually present in the repository;

Channel Hub's production Design Studio integration and binding reports as a working exemplar, without copying recipe-specific semantics.

Reader truth

the latest Reader logical, polish, participation, final UI/UX closeout and work-file upload reports actually present;

every Reader Shape Contract module, including predecessor and successor;

canonical Shape Contract hash input/canonicalization code;

Reader metadata contract, runtime adapter/model, presentation token projection and final Reader stylesheet;

Reader preview primitives/catalog data already present;

Reader preset catalog(s);

the finalized readerArchiveBlock, ReaderView, composer/runtime and discussion/profile surfaces as needed to verify presentation ownership;

all Reader contract/unit/browser suites, including the post-closeout work-file upload coverage.

Global Design Studio truth

production Shape Contract registry and eligibility reader;

preview registry, preview descriptors, static preview loader map and production eligibility checks;

control registry, control descriptors, static control loader map and property-kind compatibility rules;

preset expansion and description logic;

Studio presentation resolver/diagnostics/contrast authority;

Studio runtime/host/controller and Command integration;

dry-run/Apply HTTP/service boundary;

Config Core presentation envelope, mutation integration, CAS/idempotency, invalidation and rollback concern;

runtime semantic presentation projection;

Design Studio binding lifecycle/operator implementation;

production build/bundle isolation tests.

Fonts / paints

the real font registry loaded by the frontend;

existing Reader-approved font identities;

solid/linear/radial paint schemas and canonicalization;

the common contrast authority used by Studio.

Do not trust an older report when current source disagrees.

4. Pre-edit reconciliation ledger — required deliverable

Before editing, produce an internal ledger containing every one of the 12 expected Reader coordinates with at least:

Required column

Meaning

contract surface

exact declared surface key

property key

exact declared property

schema kind

color/font/paint/scale/etc. from source

scope

Verse/surface/other exact contract scope

default/resolved source

where the canonical Reader value originates

actual runtime consumer

token/semantic adapter that consumes it

actual rendered surface

final Reader selector/component role, for proof only

compatible control

exact registered control key/factory

preview descriptor

exact Reader preview key

preview loader

literal loader entry

preset coverage

which of the six presets supplies/omits it

accessibility/dependency rule

contrast or dependency authority, if any

status

MATCH / MISSING_CONTROL / MISSING_PREVIEW / DEAD_BINDING / CONTRACT_MISMATCH / other typed result

Also enumerate the seven expected final Reader surfaces and prove there are no user-approved mutable properties missing from the current contract and no contract property that no longer maps to a real final surface.

Checkpoint A

Classify the frozen D-040 successor as exactly one of:

FROZEN_CONTRACT_VALID — preferred. Continue without modifying it.

VERSIONED_SUCCESSOR_REQUIRED — only when executable repository truth proves the frozen contract is normatively wrong or incomplete.

Styling polish, renderer geometry, fixed typography hierarchy, work-file UI, paging geometry, Focus mechanics, setup layout and other protected renderer semantics are not justification for contract churn.

If a successor is required, record the exact defect and why it cannot be fixed purely in registry/projection/renderer integration. Do not silently expand owner mutability.

Unless a real architectural contradiction is uncovered, proceed automatically to Pass 2.

PASS 1 — Reconcile the frozen Reader contract against final repository truth

5. Shape Contract preservation or successor rule

Preferred path: preserve D-040

If all 12 coordinates remain truthful:

do not edit the frozen contract;

recompute and pin the expected digest in tests;

prove predecessor digest stability too;

prove exactly 12 coordinates and seven intended surfaces;

prove fixed/protected semantics remain non-mutable;

prove every declared value can be represented by a registered control;

prove every mutable surface has a real preview descriptor;

prove every preset expands under the same frozen contract.

Exceptional path: create a successor

Only if Checkpoint A returns VERSIONED_SUCCESSOR_REQUIRED:

preserve D-040 unchanged and hash-stable;

create a versioned Reader Shape Contract successor through the existing lifecycle conventions;

change only the normative terms required by the discovered defect;

keep the owner's approved mutability philosophy unchanged unless current explicit owner direction requires otherwise;

regenerate/review the exact digest through canonical hash authority;

update Reader preset/preview/control compatibility only as necessary;

run predecessor + successor hash tests;

leave the successor registry-ready and canary-ready, but do not bind a Verse;

document the new exact hash prominently in the final handoff.

Never rewrite a frozen hash expectation simply to make a failing test green.

6. Post-polish regression gate

The work-file upload change landed after the previous 214/214 Reader browser certification and touched Reader runtime/view/CSS paths. Before declaring the integration baseline healthy, rerun the complete current Reader floor, not merely the work-upload focused tests.

At minimum include all repository-current equivalents of:

Reader final closeout;

Reader final polish;

Reader stabilization;

Reader responsive accessibility;

Reader Phase 5/runtime;

Reader participation;

Reader work-file upload;

Reader Shape Contract predecessor/successor hash suites;

Reader metadata/runtime/work-adapter/catalog compiler contracts;

Resource Core contracts needed by the new direct file flow.

If a previous count such as 214 or 251 has changed because tests were legitimately added, report the new count; do not delete tests to preserve an old number.

This gate exists to certify the current combined Reader, including the late file-upload addition, before Studio wiring is blamed for unrelated drift.

PASS 2 — Complete Reader ingestion, preview/control catalogs, runtime projection and Apply convergence

7. Reader production eligibility and registry integration

Make the exact eligible Reader contract discoverable through the same production Shape Contract authority used by Design Studio.

Required behavior:

exact recipe/archetype/version/schema/capability/hash match only;

frozen/non-test/canonical-eligible contract only;

no nearest-version or fallback contract;

no synthetic contract in production eligibility;

no contract descriptor for an unbound Reader Verse;

no owner Command solely because recipeKey === reader;

no instance binding is created by registry lookup;

no real Reader is bound in this execution.

The registry may safely know how to resolve an exact Reader contract while every current unbound Reader remains unavailable to Studio until explicitly stamped through the binding authority.

Prove both positive exact-contract recognition and negative wrong-hash/wrong-version/test-only/unbound behavior.

8. Reader preview catalog

Design Studio must be able to ask the contract what surfaces exist and render the correct deterministic Reader specimen without hard-coded special-case navigation in the global Studio.

Reconcile or implement Reader preview descriptors for all mutable surfaces represented by the final contract. Expected semantic set:

Reader shell;

top mast;

archive identity;

topic rail;

curator card;

works/work-title treatment;

discussion surface.

If the repository already has these previews, verify and repair rather than duplicate.

Preview requirements

deterministic, synthetic, safe fixture content only;

visually recognizable as the final polished Reader, not an obsolete pre-polish version;

isolated enough to understand the selected surface;

still representative of inherited Verse-wide values;

desktop/tablet/phone-capable through the Studio frame system;

appropriate states where the property meaning changes visually;

no production data fetch;

no Resource URL, user identity or live Verse content;

literal static loader mappings only;

no arbitrary contract-supplied module path;

preview surface keys exactly correspond to contract declarations;

no fake control for protected/non-mutable geometry.

The work-file upload surface is content behavior, not a new mutable surface. It may appear as deterministic content in a work preview if useful, but must not manufacture a new contract coordinate.

Preview parity proof

For every mutable coordinate, edit the value locally in Studio and prove the corresponding preview visibly changes. A preview that loads but ignores the property is a failure.

Also prove that inherited/reset values reconstruct the canonical Reader appearance.

9. Reader control catalog

For every contract property, resolve its schema kind to an existing global Studio control when compatible.

Expected families include the repository's registered equivalents of:

font selection;

color/hex input;

structured paint where declared;

bounded scalar/size selection where declared.

Do not create Reader-only controls for a schema kind already supported globally.

If a genuinely missing generic control capability is discovered:

add it once to the global control library;

type it against the existing value schema;

prove Channel Hub and Reader compatibility;

keep it contract-driven;

do not widen the value grammar beyond what the existing schema authorizes.

UX/validation philosophy

Keep the established Design Studio policy from the completed Studio refinement:

owners get broad creative freedom inside contract-declared presentation coordinates;

hexadecimal color entry remains genuine free-form valid color input where the schema permits it;

font options come from sanctioned/loaded registries, with visibly distinct choices;

blocking restrictions exist for real contradictions such as illegibility, insufficient contrast, invalid structured paint, forbidden scope/property or incompatible values;

do not invent aesthetic taste restrictions;

validation copy is user-friendly and actionable while typed server diagnostics remain precise internally.

Do not lower accessibility floors merely to make presets pass.

10. Six Reader presets

The repository is expected to already have six Reader-specific presets. Treat them as recipe-owned data and verify rather than casually regenerate.

For each preset prove:

stable key/version/status;

compatible with the selected exact Reader contract;

expansion emits only contract-declared semantic coordinates;

deterministic switching;

no layout/logic mutation;

reset/inheritance semantics work;

local granular edits can coexist according to the existing Studio preset rules;

preview visibly reflects the preset;

contrast/dependency validation passes or the preset is correctly identified as invalid and fixed at the recipe data source rather than bypassed.

If the presets are already frozen identities, do not rename/re-version them merely for polish.

11. Reader semantic runtime projection

Trace every Reader presentation value through the full runtime path.

The expected flow is:

exact bound Reader instance
  -> eligible frozen Shape Contract
  -> Config Core presentationOverrides
  -> Design Studio semantic resolution
  -> Reader runtime presentation projection
  -> final Reader tokens/semantic props
  -> real Reader renderer

Required proof:

an unbound Reader behaves exactly as it does today;

an eligible bound fixture receives semantic values only;

unset coordinates inherit canonical Reader defaults;

each of the 12 coordinates affects only its approved visual responsibility;

no arbitrary CSS/class/selector/property name crosses the persistence boundary;

no Reader content field is moved into Config Core;

no Design Studio override mutates layout, publishing behavior, work visibility, permissions, resources, discussion logic, subaccounts or saved works;

desktop/tablet/phone resolve safely from the same semantic values according to Reader responsive ownership;

contrast/dependency evaluation uses the existing single authority.

Test actual projection into the final Reader component/token layer, not just describeNamedPreset() output.

12. Global post-Apply automatic reload

Implement §2 at the shared Design Studio boundary.

Preferred ownership

The server remains responsible for deciding and committing Apply. Once the client receives an accepted/replayed authoritative success, a single frontend orchestration owner should close/converge the Studio and refresh the current Verse through the established navigation/runtime boundary.

Avoid scattering window.location.reload() calls throughout controls or recipe adapters. If the application already has a single Verse reload/re-entry primitive, reuse it. A deliberate full document refresh is acceptable only if it is the repository's safest canonical way to guarantee the newly projected Config Core state is loaded.

Edge cases that must be exercised

Apply accepted on first request;

response lost then retry returns replay;

Apply conflicts because revision changed;

dependency/contrast failure after review;

server/network failure;

user double-submits;

Studio is opened from a deep Reader work route;

Studio is opened from Channel Hub;

fixture-only Studio has no live Apply authority.

The result the owner experiences must be simple: Apply succeeds → the current Verse reloads itself → the new design is visible.

13. Command and eligibility behavior

Reader must use the already-established Design Studio Command entry. Do not add a Reader-local Studio button or second route.

Prove:

unbound Reader owner: no authorized Studio command/descriptor;

exact bound synthetic/test Reader fixture: authorized descriptor when all other server conditions pass;

member/non-owner: no command and direct API denial;

wrong contract hash/version: unavailable;

suspended binding: unavailable;

production registry recognition alone never grants access;

Creator is not given a new Studio activation path unless existing architecture already requires one.

14. Checkpoint B — integration completeness

Before final certification, produce an internal matrix proving:

selected frozen/successor contract exact hash;

seven mutable surfaces recognized;

exactly the intended mutable coordinate count;

every coordinate has a compatible control;

every surface has a preview;

all expected presets are visible/expandable;

local preview responds to all coordinates;

semantic runtime projection consumes all coordinates;

Apply persists through the canonical Config Core path;

successful Apply invokes the generic one-shot Verse refresh;

unbound Reader remains unchanged/unavailable;

Channel Hub regression stays green.

Do not proceed to certification with TODO, fake adapters or mocked production registry entries hidden behind success assertions.

PASS 3 — Full certification and exact canary handoff

15. Design Studio ingestion certification

Exercise the Reader through the actual Studio contract ingestion path, not a Reader-specific test screen.

Surfaces

At minimum certify each contract-declared mutable surface individually and in a whole-Reader composition preview.

Controls

For every coordinate prove:

displayed only because the contract declares it;

correct label/help/target semantics;

correct control type;

local edit changes preview;

reset restores inheritance;

invalid value blocks with understandable copy;

valid creative/extreme value is allowed when contrast/dependencies remain safe.

Presets

For every Reader preset prove:

appears only for compatible Reader contract;

preview changes deterministically;

no non-Reader leakage;

preset → granular edit → reset/switch sequence is deterministic.

Frames

Use the Studio's real supported frame system. At minimum exercise desktop, tablet, phone and 200% zoom for Reader previews. The preview itself must not overflow or pretend protected Reader layout geometry is editable.

16. Apply / persistence certification without a real production Verse

Use the repository's established synthetic/disposable integration mechanisms to prove the complete flow without binding production data.

Exercise:

bootstrap;

local draft;

dry-run with zero writes;

review;

accepted Apply;

replay-safe accepted Apply;

stale revision conflict;

validation/contrast failure;

reset/delete operation;

rollback concern validation where applicable;

post-Apply automatic Verse refresh orchestration;

persistence reconstruction after simulated re-entry.

Do not weaken server checks to make a fixture convenient.

17. Security/adversarial matrix

Re-prove at least:

unauthenticated denial;

ordinary Reader member cannot acquire Studio authority;

owner role spoof in the browser grants nothing;

wrong Verse/recipe/instance denied;

unbound instance denied;

wrong/future/legacy/test-only contract denied;

wrong hash denied;

unknown surface/property denied;

value kind mismatch denied;

forbidden scope denied;

layout/logic property attempt denied;

invalid contrast/dependency result produces zero write;

stale revision produces zero write;

idempotency mismatch rejects;

replay produces one mutation result;

client cannot persist CSS/selectors/URLs as presentation state;

Reader work Resource data never becomes presentation authority.

18. Regression floor

Run one final combined state after the last product edit. Do not certify by citing focused runs performed before the last change.

Reader

every Reader backend contract suite;

every Reader browser suite, including final closeout and work-file upload;

responsive/accessibility floor;

participation/presence/discussion/profile/save/longform behavior;

direct Resource work-file flow;

both Shape Contract hash suites.

Design Studio / Config Core

registry eligibility/isolation;

preview registry/static loaders;

control registry/static loaders;

preset expansion;

operation generation;

dry-run/Apply/rollback/idempotency/CAS;

semantic runtime projection;

Command descriptor integration;

post-Apply refresh tests;

production isolation/anti-hardcoding.

Channel Hub regression

Because automatic refresh is global, run the relevant Channel Hub Studio activation/Apply regression and prove its existing contract/binding behavior remains intact.

Build hygiene

frontend production build;

backend syntax for touched files;

scoped ESLint;

git diff --check on implementation paths;

bundle marker scan proving fixture/probe identities do not leak into the production entry graph.

If counts differ from older reports, report both the new count and why.

19. Final production-readiness state

The execution may call itself GREEN / CANARY_READY only if all of the following are true:

current Reader implementation regression floor is green after the work-file change;

the exact selected Reader contract is frozen and hash-stable;

or, if required, a versioned successor is complete, frozen/hash-certified and registry-ready while the old frozen contract remains intact;

production registry can resolve the exact Reader contract;

no production Reader is bound accidentally;

every mutable contract property has a verified control;

every mutable contract surface has a verified preview;

all Reader presets pass expansion/preview/accessibility rules;

actual semantic projection reaches the final Reader renderer;

Studio can ingest Reader without Reader-specific global UI branching;

successful Apply automatically refreshes the current Verse exactly once;

failed Apply never refreshes or destroys the draft;

Channel Hub regression remains green;

build/bundle/isolation gates pass;

no production mutation occurred.

If any item is unresolved, issue YELLOW with the exact bounded blocker. Do not hide it behind an overall green test count.

20. Exact canary handoff required in the report

The final report must end with an operator-ready but not executed Reader canary handoff containing:

exact archetype key;

exact recipe key/version;

exact selected Shape Contract schema/capability versions;

exact contract digest;

production registry recognition result;

expected lifecycle state before binding;

exact binding operator command template using the repository's real CLI syntax;

inspect command before/after template;

live certification checklist;

mass-binding/default-binding recommendation only after the canary passes;

seal recommendation only after live certification, never before it.

Do not invent the canary Verse id. The owner will select a real Reader Verse after this source-side gate is green.

Canary live test expected next

The subsequent owner-controlled live test should prove:

inspect says unbound before stamping;

exact bind succeeds;

owner receives the Studio command;

Studio opens against the real Reader contract;

all seven Reader surfaces and expected controls appear;

all Reader presets preview;

representative changes apply;

the Verse reloads itself immediately after Apply;

reloaded real Reader matches the intended preview;

persistence survives another reload;

member/non-owner authority remains absent;

rollback/reset works;

no layout/logic/content capability changed;

only after this passes may remaining Reader instances be mass-bound and future Reader creation be configured for exact default binding.

21. Explicitly out of scope

Do not use this execution to:

redesign Reader again;

add new Reader content/product features;

add more mutable properties because they look fun;

change Reader subaccount fields;

redesign Design Studio chrome;

rewrite Channel Hub;

migrate legacy Reader media broadly;

mass-bind existing Reader Verses;

auto-bind future Reader instances yet;

seal a Reader contract binding;

apply production migrations;

deploy;

commit or push unless separately authorized;

alter predefined Verses or pinned legacy self-Verses.

Future default binding is deliberately after the real canary. We want one exact production proof before making Reader eligibility automatic for every future instance.

22. Dirty-worktree discipline

The repository may already contain owner work and predecessor changes.

Inspect git status before editing.

Classify dirty paths by owner/scope.

Preserve unrelated changes.

Never reset/clean/stash broadly.

Do not regenerate unrelated evidence.

If a required file has overlapping user edits, merge surgically and disclose it.

Record every touched path in the report.

23. Required final report structure

Write a final report under the repository's established Variant Layer/Reader report location containing:

Executive verdict — GREEN / CANARY_READY or exact YELLOW reason.

Baseline HEAD and dirty-worktree ownership.

Mandatory sources actually read.

12-coordinate reconciliation ledger.

Frozen-contract verdict and exact hash(es).

Contract changes, if and only if a successor was required.

Reader preview catalog matrix.

Reader control catalog matrix.

Reader preset certification.

Runtime semantic projection proof.

Global post-Apply auto-refresh implementation and proof.

Command/eligibility/registry result.

Security/adversarial result.

Reader + Design Studio + Channel Hub regression totals.

Build/lint/bundle isolation result.

Fixed / deferred / residual-risk classification.

Production mutation statement.

Exact unexecuted canary handoff from §20.

The report must distinguish clearly between:

source integration complete;

production migration state;

deployed/not deployed;

registered contract;

bound instance;

sealed instance.

Those are not interchangeable states.

24. Final stop condition

Stop only when the repository is in this state:

Reader is Design-Studio-ingestible and canary-ready. The final frozen Reader contract (preferably unchanged D-040) is recognized by the production contract registry; all declared mutable surfaces have real deterministic previews; every declared property resolves to a compatible global Studio control; all Reader presets expand and preview correctly; semantic presentation values project into the final Reader renderer; Config Core remains the sole Verse-presentation writer; successful Design Studio Apply now automatically refreshes the current Verse once so the committed design is immediately visible; failure paths preserve the draft and never refresh; Reader, Design Studio and Channel Hub regression floors are green; no real Reader Verse was bound, mass-bound, sealed, deployed or otherwise mutated. The next step is one owner-selected Reader canary binding and live certification.

If the existing frozen D-040 contract remains truthful, do not change it. If repository truth proves otherwise, preserve it and deliver a fully certified versioned successor instead.