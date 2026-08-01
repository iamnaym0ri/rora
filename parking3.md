# Variant Layer — Global Verse Design Studio DS-R2 Static Control and Preview Registry Foundation Brief

**doc_key:** `variant_layer_global_verse_design_studio_ds_r2_static_control_preview_registry_foundation_brief`

**Executor:** Codex 5.6 Sol

**Execution mode:** one fresh context window

**Predecessors:** DS-R0 Current-State Recon; DS-R1 Logical Foundation GREEN

**Phase type:** dormant frontend/shared registry architecture, semantic control behavior, safe preview-envelope architecture, compatibility proof, and bundle isolation

**Implementation boundary:** static registry foundations and test-owned proof only

**Activation boundary:** no live Studio, no real recipe registration, no Config Core integration

---

## 1. Mission

Build the two static libraries the future global Verse Design Studio will use:

1. a versioned **design-control registry foundation**;
2. a versioned **recipe/surface preview registry foundation**.

DS-R2 must connect those registries to the exact dependency-injected authorities created by DS-R1:

```js
controlKeyAuthority.has(key, valueSchema)
previewKeyAuthority.has(key, recipeKey, surfaceKey)
rendererKeyAuthority.has(key, recipeKey)
profilePayloadAuthority.supports(contractKey, version, fields)
```

The registries must let a validated Shape Contract determine:

- which design-control family is compatible with a declared property;
- which preview family is compatible with a declared recipe surface;
- how a control converts user intent into strict semantic draft operations;
- how a preview receives safe deterministic fixture data plus resolved presentation values;
- which versions, value kinds, units, scopes, and responsive frames are supported;
- how unsupported or unknown keys fail closed;
- which dormant modules may later be lazy-loaded through repository-owned static mappings.

This is not the visual Design Studio phase. Do not design or implement the final overlay, right-side section navigation, preview canvas, inspector layout, or production-grade styled controls. DS-R2 establishes the library contracts and logical component boundaries that Claude Design and Claude Code Opus 5 will later use.

Use only synthetic/test recipe identities. The owner is concurrently polishing Channel Hub and recording its final base presentation and mutable visual values. Do not register real Channel Hub controls, previews, renderer surfaces, or its unfinished Shape Contract.

End with a report and exact DS-R3 design/implementation handoff. Do not begin DS-R3.

---

## 2. Confirmed architecture

Treat these decisions as binding.

### 2.1 One global Studio

The Verse Design Studio is one global contract-driven system. It does not fork by recipe.

The future runtime flow is:

```text
validated recipe Shape Contract
        |
        +-- controlKey ----> static control registry
        |
        +-- previewKey ----> static preview registry
        |
        +-- rendererKey ---> recipe-owned renderer authority
        |
        v
local draft + deterministic preview
        |
        v
future Config Core dry-run/Apply
```

### 2.2 Recipe-owned rendering and profiles

Recipes own their presentation blocks and profile surfaces.

The preview registry may later point to thin, pure wrappers around recipe-owned presentation primitives. It must not create a universal profile renderer.

Profile preview support means:

- a recipe declares its profile surface and recipe-owned renderer key;
- a preview wrapper receives a synthetic safe profile envelope;
- no live account/profile transport or private payload is loaded;
- no global visual profile adapter is introduced.

### 2.3 Static allowlisted modules

Contracts contain stable keys, never component paths.

The registries map stable keys to repository-owned metadata and static/lazy loader functions. No arbitrary:

- imports;
- file paths supplied by contracts;
- URLs;
- JSX in data;
- JavaScript in data;
- HTML;
- CSS;
- expressions;
- remote modules;
- runtime compilation.

### 2.4 DS-R1 remains authority

Do not weaken or silently reinterpret:

- Shape Contract schema `1.0.0`;
- semantic override schema `1`;
- local draft schema `1`;
- resolver `design_presentation_resolver_v1`;
- target authority `presentation_target_authority_v1`;
- exact contract binding;
- status/hash/freeze rules;
- declarative-only boundary;
- base → Verse → surface → group → entity → draft precedence;
- reset-as-deletion;
- fail-closed compatibility;
- recipe-owned profile presentation.

If DS-R2 proves that a necessary registry capability cannot be represented through DS-R1’s stable interfaces, stop and report a bounded DS-R1.1 requirement. Do not mutate the foundation opportunistically.

### 2.5 Concurrent Channel Hub polish

The owner is changing Channel Hub frontend visual/UX source and recording:

- polished base values;
- mutable or fixed classification;
- allowed values and scopes;
- required control families;
- required preview surfaces;
- accessibility/responsive requirements;
- deferred logical changes.

DS-R2 must remain isolated from those paths and decisions.

### 2.6 Future visual direction

Carry, but do not implement, this owner direction:

- global overlay;
- available choices/sections on the right;
- selecting a choice shows its registry preview above;
- compatible registry controls appear below the preview;
- contract determines what appears;
- future Claude Design creates the accepted visual specification;
- Claude Code Opus 5 implements that accepted design.

The registries must provide enough metadata and stable interfaces to support this composition without specifying UI layout.

---

## 3. Authority and source order

Resolve conflicts in this order:

1. this brief and current owner decisions;
2. repository instructions;
3. governing Variant Layer blueprint and decisions;
4. current source, schemas, and tests;
5. DS-R1 report and implementation;
6. DS-R0 recon;
7. earlier accepted reports and historical design evidence.

Verify DS-R1 implementation in source. Do not rely only on its report.

---

## 4. Mandatory source set

Read before editing:

1. repository `AGENTS.md`;
2. this execution brief;
3. Variant Layer context;
4. blueprint;
5. decisions ledger;
6. DS-R0 report;
7. DS-R1 report;
8. every DS-R1 `shapeContracts/**` module;
9. dormant `presentationOverridesSchema.js`, `presentationResolver.js`, and diagnostics;
10. all DS-R1 synthetic fixtures and suites;
11. current frontend build/Vite/module conventions;
12. current block registry and lazy-loading patterns;
13. existing Command/Creator control primitives for reuse classification only;
14. existing action sheet/overlay/focus primitives for later handoff only;
15. Switchboard fixtures, presentation components, and harness isolation patterns, read-only;
16. other recipe-owned presentation blocks, read-only;
17. account/profile renderer and safe-envelope contracts, read-only;
18. Resource Core frontend access/picker patterns, read-only;
19. frontend contract-test conventions;
20. production bundle-isolation tests and current `dist` posture.

---

## 5. Dirty-worktree and parallel-work rules

Before editing:

1. record branch and HEAD;
2. classify all dirty paths;
3. distinguish DS-R1 files from owner/frontend polish;
4. preserve all unrelated work;
5. use explicit path/hunk ownership;
6. do not stage broadly;
7. do not reset, clean, stash, rebase, amend, or discard.

Do not edit:

- Channel Hub Switchboard source/CSS;
- Channel Hub account/profile components;
- Channel Hub runtime;
- Channel Hub recipe defaults;
- the owner polish ledger;
- `docs/designSpecs.html`;
- the archived legacy recipe;
- current Config Core production modules;
- Creator;
- Command Panel.

If a required registry path collides with owner work, stop and report it.

No commit, push, PR, deployment, flag change, environment change, migration, or production operation is authorized.

---

## 6. Required pre-edit decisions

Before implementation, answer in the report/progress ledger:

1. Which location can be imported by both backend validation and frontend tooling without creating a backend→React or frontend→backend runtime dependency?
2. What is the single authoritative metadata source for control and preview keys?
3. How will frontend component loaders remain static while backend validation remains React-free?
4. How will registry-version compatibility bind to DS-R1 contract compatibility?
5. Which control behaviors can be implemented headlessly before visual design?
6. Which preview behaviors can be implemented as safe envelopes before recipe components are registered?
7. How will test-only loaders prove lazy/static behavior without entering production bundles?
8. How will compound/multi-property operations be represented without weakening DS-R1?
9. Can multi-property presets be expressed using current DS-R1 contracts, or is a later DS-R1.1 contract extension required?
10. How will future Channel Hub preview wrappers consume real pure primitives without importing transports?
11. Which current Creator/Design-sheet primitives are reusable logically, and which should not be carried into the new visual design?
12. How will Resource image controls remain logically present but authority-inactive until DS-R4?

Do not begin edits until these questions have source-grounded answers.

---

## 7. Authorized implementation

### 7.1 One authoritative registry metadata catalog

Create one repository-owned, React-free, versioned metadata authority that describes:

- control definitions;
- preview definitions;
- registry versions;
- stable keys;
- compatibility metadata;
- status such as `active`, `experimental`, `deprecated`, or `testOnly`;
- loader identity keys without contract-provided paths;
- supported Shape Contract schema/capability versions.

Both backend contract-key authorities and frontend registry factories must derive from or prove byte/semantic parity with this one authority.

Do not maintain two hand-copied lists that can drift.

If build/module constraints require generated projections, the source authority and deterministic generation/parity proof must be explicit. Do not add an unreviewed build-time code generator unless necessary.

### 7.2 Control registry metadata

Each control-family definition must declare at least:

```js
{
  key,
  version,
  status,
  mode: "single|compound_capable",
  supportedValueKinds,
  supportedUnits,
  supportsScopes,
  compatibilityVersion,
  loaderKey,
  accessibilityContract,
  operationContract,
  testOnly
}
```

Exact names may adapt to repository conventions, but semantics must remain.

Control metadata must not include:

- component code;
- raw JSX;
- CSS;
- arbitrary import strings exposed to contract data;
- callbacks serialized into metadata;
- recipe-specific values;
- actor authority;
- server mutation endpoints.

### 7.3 Initial control-family catalog

Create logical definitions for the minimum first library:

- `enum.segmented.v1`;
- `enum.select.v1`;
- `color.solid.v1`;
- `color.palette.v1`;
- `typography.family.v1`;
- `typography.weight.v1`;
- `number.range.v1`;
- `length.range.v1`;
- `radius.range.v1`;
- `spacing.range.v1`;
- `shadow.preset.v1`;
- `resource.image.v1`;
- `inherit.reset.v1`.

Use exact DS-R1 value-schema compatibility.

Do not implement final styled React controls. Implement only:

- registry metadata;
- compatibility predicates;
- headless value normalization/validation adapters where needed;
- semantic local-draft operation generation;
- safe control view-model descriptors for the future UI;
- test-only loader probes.

If one listed family cannot be represented honestly yet, mark it experimental/unsupported with a typed reason; do not fabricate behavior.

### 7.4 Control compatibility

Given a validated DS-R1 property descriptor, the registry must determine:

- supported or unsupported;
- exact reason/code;
- compatible control version;
- expected input/output value kind;
- units/bounds/enum choices;
- scope compatibility;
- reset capability;
- whether compound operation batching is supported;
- required authority hooks not yet active.

The registry may not:

- modify contract bounds;
- broaden enum values;
- infer scopes;
- reinterpret unsupported value kinds;
- claim actor authority;
- accept unknown control keys.

### 7.5 Semantic control view model

Create a pure headless adapter that converts:

- validated property descriptor;
- current effective value/source;
- selected target/scope;
- local draft state;
- registry metadata;
- validation diagnostics;

into a bounded control view model suitable for a future component.

It may expose:

- label key;
- control key/version;
- current and draft value;
- inherited source;
- allowed bounds/options/units;
- reset availability;
- supported/unsupported state;
- validation messages;
- operation descriptors.

It must not contain:

- React elements;
- arbitrary HTML;
- callbacks carrying authority;
- live mutation functions;
- endpoint URLs;
- private content.

### 7.6 Semantic operation generation

Implement a pure operation generator that produces only DS-R1-valid local draft operations:

```js
{ operation: "set", scope, propertyKey, value }
{ operation: "delete", scope, propertyKey }
```

Requirements:

- revalidate through DS-R1;
- preserve exact contract binding;
- preserve selected scope;
- canonicalize values;
- no direct mutation of durable overrides;
- no network/write;
- reset becomes `delete`;
- duplicate same-property operations collapse deterministically only under an explicit rule;
- operation batches are ordered deterministically;
- invalid values produce typed diagnostics and no operation.

### 7.7 Compound-control and preset boundary

The future Studio needs controls such as palettes or themes that may change several semantic properties together.

DS-R2 must support a headless **atomic operation batch**:

```js
{
  batchKey,
  operations: [validated set/delete operations],
  affectedProperties,
  diagnostics
}
```

However:

- every operation must target an independently declared mutable property;
- the batch cannot introduce undeclared properties or scopes;
- the batch cannot change product logic;
- it cannot persist directly;
- recipe-specific preset values may not be invented by the global registry;
- the global registry supplies the batching behavior, while a future recipe contract or reviewed recipe-owned descriptor must supply permitted preset values.

Determine whether DS-R1 can express recipe-owned multi-property presets safely.

If it cannot, produce an exact DS-R1.1 proposal in the report and keep compound presets test-only/dormant. Do not modify Shape Contract schema `1.0.0` in DS-R2.

### 7.8 Preview registry metadata

Each preview-family definition must declare at least:

```js
{
  key,
  version,
  status,
  recipeCompatibility,
  surfaceCompatibility,
  contractCompatibility,
  loaderKey,
  fixtureKey,
  supportedFrames,
  supportedStates,
  privacyContract,
  transportContract,
  testOnly
}
```

The registry must distinguish:

- global generic specimens;
- recipe/surface-specific previews;
- profile-surface previews;
- whole-composition previews;
- test-only probes.

No real recipe preview is registered in DS-R2.

### 7.9 Safe preview envelope

Create a strict safe preview-envelope schema containing only:

- exact synthetic recipe/contract identity;
- surface key;
- synthetic target kind/identity;
- validated resolved presentation;
- local draft overlay/result;
- property-source diagnostics;
- deterministic synthetic content fixture;
- frame key;
- state key;
- fixture/provenance marker;
- bounded metadata required by the preview component.

Reject:

- real actor/user/member identifiers;
- auth/session data;
- email/private profile fields;
- live messages/content;
- signed/raw Resource URLs;
- database rows;
- route/service objects;
- Supabase/Axios clients;
- Command handlers;
- mutation functions;
- timers/randomness/current clock;
- unbounded fixtures.

### 7.10 Preview fixture factory

Implement a pure deterministic fixture-factory interface:

```js
makePreviewFixture({
  fixtureKey,
  seed,
  stateKey,
  frameKey,
  targetKind
})
```

Requirements:

- deterministic byte-equivalent output;
- synthetic identities only;
- bounded content;
- no ambient time/randomness;
- no network;
- no filesystem at runtime;
- no private content;
- explicit fixture-only marker;
- recipe/surface compatibility validation.

Use synthetic recipes from DS-R1.

### 7.11 Preview view model

Create a pure adapter that combines:

- validated preview definition;
- safe fixture;
- effective presentation result;
- local draft;
- selected frame/state;

into a bounded preview view model for the future component.

It must preserve:

- value/source diagnostics;
- unsupported/invalid state truth;
- no mutation authority;
- deterministic frame/state selection;
- explicit fixture-only semantics.

Do not render React UI in this phase.

### 7.12 Static loader-map foundation

Create repository-owned static loader-map factories for future controls and previews.

Requirements:

- no loader path comes from a Shape Contract;
- no arbitrary dynamic import expression;
- loader keys resolve only through literal/static mappings;
- unknown loader key fails closed;
- test-only probe modules prove loader behavior;
- loader invocation is lazy;
- registry construction performs no imports/network/side effects;
- production bundles do not include test fixtures/probe components;
- no real recipe component is loaded.

The loader map may resolve to test-only lightweight modules for proof. Do not create final styled components.

### 7.13 Backend key authorities

Implement React-free authorities satisfying DS-R1:

```js
controlKeyAuthority.has(key, valueSchema)
previewKeyAuthority.has(key, recipeKey, surfaceKey)
```

If appropriate, also provide test/dormant authorities for:

```js
rendererKeyAuthority.has(key, recipeKey)
profilePayloadAuthority.supports(contractKey, version, fields)
```

Do not claim ownership over existing production renderer/profile catalogs. Use synthetic/test definitions only unless integrating current safe vocabularies read-only is necessary and explicitly proven nonactivating.

### 7.14 Frontend registry factories

Create dormant factory APIs, not global runtime singletons:

```js
createDesignControlRegistry(...)
createDesignPreviewRegistry(...)
```

Factories should:

- accept validated catalog projections;
- validate version/parity;
- expose lookup/list/support methods;
- return frozen results;
- load modules only on explicit call;
- expose no authority or transport;
- reject unknown keys and version mismatches;
- support test injection.

Do not import these factories from current production entrypoints.

### 7.15 Registry/version compatibility

Bind:

- Shape Contract `controlRegistryVersion`;
- Shape Contract `previewRegistryVersion`;
- catalog version;
- individual control/preview version;
- compatible Shape Contract schema/capability ranges.

Use strict reviewed ranges or exact versions. No nearest-version fallback.

Unknown or incompatible versions must:

- produce typed unsupported diagnostics;
- disable only the affected property/preview where safe;
- prevent future Apply for affected operations;
- never select another recipe’s control/preview;
- never resolve archived/test-only entries in production eligibility.

### 7.16 Typed diagnostics

Add stable diagnostics for:

- unknown registry version;
- unknown control key;
- unknown preview key;
- incompatible value kind;
- incompatible unit;
- incompatible scope;
- incompatible contract version;
- unsupported control;
- unsupported preview;
- loader unavailable;
- loader key mismatch;
- test-only entry in production eligibility;
- invalid operation generation;
- invalid operation batch;
- preset schema unavailable;
- invalid preview envelope;
- invalid fixture;
- fixture privacy violation;
- nondeterministic fixture;
- transport/side-effect violation;
- catalog parity mismatch.

Public forms must omit source paths, stack traces, fixture internals, and arbitrary input bodies.

### 7.17 Dormancy and isolation

Prove:

- no current frontend production entrypoint imports registries;
- no current backend production entrypoint imports key authorities;
- no current Shape Contract production registry exists;
- no real recipe is registered;
- no Config Core module uses control/preview registries;
- no Creator/Command path uses them;
- no Channel Hub path uses them;
- no frontend production build includes synthetic fixture/probe markers;
- registry construction performs no loader calls;
- no network/database/storage/timer/clock/randomness occurs;
- no CSS/HTML/JS is accepted from contract data.

---

## 8. Suggested module topology

Adapt to current repository conventions when necessary while preserving ownership.

Possible neutral/shared authority:

```text
shared or backend-safe design-studio registry metadata/
  registryCatalog.js
  registryVersions.js
  registryDiagnostics.js
  controlDefinitions.js
  previewDefinitions.js
```

Possible frontend dormant foundation:

```text
rora-frontend/src/designStudio/
  registries/
    controlRegistry.js
    previewRegistry.js
    staticControlLoaders.js
    staticPreviewLoaders.js
    registryDiagnostics.js
  controls/
    controlViewModel.js
    controlOperations.js
    compoundOperations.js
  previews/
    previewEnvelope.js
    previewFixtureFactory.js
    previewViewModel.js
  __tests__/
  __fixtures__/
```

Possible backend/Shape Contract adapters:

```text
backend-logic/verseArch/shapeContracts/
  registryAuthorities.js
  registryCatalogProjection.js
```

Do not force cross-package imports that current build/runtime cannot support. Prefer one neutral source authority plus deterministic projections/parity proof.

---

## 9. Required synthetic registry catalog

Use only non-production identities.

### 9.1 Control definitions

Include testable definitions for:

- enum segmented;
- enum select;
- solid color;
- palette metadata;
- font family;
- font weight;
- bounded number;
- bounded length;
- radius;
- spacing;
- shadow preset;
- Resource image descriptor;
- reset/inherit.

Each must have positive and incompatible DS-R1 property examples.

### 9.2 Preview definitions

Include:

- synthetic channel-node preview;
- synthetic Verse-shell preview;
- synthetic profile-card preview;
- synthetic non-channel canvas preview;
- generic typography specimen;
- generic palette/surface specimen;
- unsupported/missing preview fixture.

All recipe-specific keys must use synthetic test recipe identities.

### 9.3 Frames and states

Support metadata for:

- desktop;
- tablet;
- phone;
- 200%-zoom equivalent;

and states such as:

- default;
- selected;
- unread/stateful;
- empty;
- loading;
- error;
- unsupported.

No visual rendering is required yet.

---

## 10. Test requirements

### 10.1 Catalog authority

Prove:

- one source of metadata truth;
- stable deterministic ordering;
- duplicate key rejection;
- key/version validation;
- backend/frontend parity;
- status/test-only eligibility;
- immutable/frozen results;
- no drift between authority and factories.

### 10.2 Control compatibility

For every initial family, prove:

- accepted value kinds;
- rejected value kinds;
- unit compatibility;
- bounds/options preserved from contract;
- scope preservation;
- no authority inference;
- unknown key failure;
- operation generation reparses through DS-R1;
- reset emits delete;
- invalid value emits no operation;
- deterministic operation batches.

### 10.3 Compound operations

Prove:

- multiple independently declared properties can form one atomic local-draft batch;
- undeclared property rejects;
- mixed scope rejects unless explicitly supported;
- recipe-specific values are not invented globally;
- order is deterministic;
- duplicate property operations resolve under an explicit tested rule;
- DS-R1.1 need is reported honestly if contract metadata is insufficient.

### 10.4 Preview safety

Prove:

- envelope strictness;
- deterministic fixtures;
- no ambient time/randomness;
- no real IDs/private fields;
- no URLs/tokens/clients/transports;
- exact recipe/surface/frame/state compatibility;
- invalid fixture rejection;
- profile preview uses sanctioned synthetic safe fields only;
- unsupported preview remains honest.

### 10.5 Loader behavior

Prove:

- construction is lazy;
- literal/static loader resolution;
- unknown loader rejects;
- contract cannot supply paths;
- one requested control/preview does not load all modules;
- test probes do not enter production bundle;
- no arbitrary dynamic imports.

### 10.6 DS-R1 integration

Re-run and preserve:

- Shape Contract foundation suite;
- presentation resolver suite;
- logical foundation isolation suite.

Replace ad hoc synthetic key authorities in tests with DS-R2 registry authorities where appropriate, without modifying DS-R1 production semantics.

### 10.7 Regression floor

Run bounded relevant contracts:

- builder catalog/compiler;
- Config Core offline/provider/runtime projection;
- recipe instances;
- Channel Hub presentation/account/adapter/fixture privacy;
- Resource Core/private storage;
- frontend syntax/lint for new registry paths;
- production frontend build only if dormant frontend modules are within build-reachable source.

If a frontend build runs, prove:

- no Studio route/mount;
- no test fixture markers;
- no synthetic recipe identifiers;
- no probe components;
- no Channel Hub polish regression.

Classify environment startup failures separately from test failures.

---

## 11. Security and correctness invariants

1. Registries are component/behavior catalogs, not actor authority.
2. Contracts select stable keys, never module paths.
3. Backend key validation remains React-free.
4. Frontend loaders remain repository-owned static mappings.
5. Controls cannot broaden contract values, bounds, or scopes.
6. Semantic operations must revalidate through DS-R1.
7. Compound operations may touch only independently declared mutable properties.
8. Preview fixtures are synthetic and transport-free.
9. Profile previews do not create a global profile renderer.
10. Resource controls retain stable Resource descriptors only and perform no access.
11. Test-only entries never become production-eligible.
12. Unknown versions/keys fail closed.
13. No archived/legacy recipe fallback.
14. No current recipe or Config Core behavior changes.

---

## 12. Explicit non-actions

DS-R2 must not:

- build the final Design Studio overlay;
- implement the right-side Studio navigation;
- implement the preview-over-controls layout;
- visually design controls;
- create production-ready styled control components;
- use Claude Design;
- modify Channel Hub;
- register real Channel Hub previews;
- register any real recipe Shape Contract;
- consume the owner’s unfinished polish ledger;
- create a global profile renderer;
- modify profile/account systems;
- change DS-R1 schema/version unless stopping for DS-R1.1;
- integrate Config Core;
- create Apply/dry-run routes;
- perform actor/target/Resource authority calls;
- integrate Command;
- integrate Creator;
- add production routes;
- create or apply migrations;
- read/write production;
- deploy;
- push;
- commit;
- change flags/environment;
- add remote/custom fonts;
- implement gradients;
- implement arbitrary animation/CSS;
- allow contract-supplied paths or code;
- import synthetic fixtures into production bundles.

---

## 13. Stop conditions

Stop and report if:

1. one authoritative registry metadata source cannot serve backend/frontend safely;
2. DS-R1 interfaces are insufficient for basic registry compatibility;
3. multi-property presets require a Shape Contract change;
4. registry integration would require editing live Config Core/Creator/Command;
5. static lazy loading cannot be proven without arbitrary paths;
6. preview safety would require live recipe transports;
7. a required path overlaps active Channel Hub polish;
8. synthetic fixtures enter production bundle;
9. an actual recipe must be registered to prove the architecture;
10. a migration or production operation becomes necessary.

Use `YELLOW` with an exact DS-R1.1 or bounded closure recommendation rather than broadening scope.

---

## 14. Required report

Write:

`docs/reports/self-verse-variant-layer/design-studio/variant-layer-global-design-studio-ds-r2-static-control-preview-registry-foundation-report.md`

Include:

1. executive verdict;
2. baseline/dirty-worktree ownership;
3. sources read;
4. pre-edit decisions;
5. files changed;
6. final registry topology;
7. authoritative metadata source and parity strategy;
8. control registry schema/catalog;
9. compatibility matrix;
10. control view-model and operation contracts;
11. compound operation result and DS-R1.1 decision;
12. preview registry schema/catalog;
13. safe preview envelope;
14. fixture factory;
15. loader-map design;
16. backend authority adapters;
17. frontend registry factories;
18. registry/version compatibility;
19. typed diagnostics;
20. synthetic catalog;
21. tests/commands/results;
22. DS-R1 regression;
23. adjacent regression;
24. bundle/isolation proof;
25. security/adversarial matrix;
26. deviations and audit mismatches;
27. findings by severity;
28. migration/no-migration result;
29. residual risks;
30. exact Claude Design DS-R3A handoff;
31. exact Claude Code Opus 5 DS-R3B implementation handoff;
32. confirmation Channel Hub polish was untouched;
33. no-commit/no-push/no-deploy/no-production statement.

Use evidence labels:

- `SOURCE_VERIFIED`;
- `CONTRACT_VERIFIED`;
- `SCHEMA_VERIFIED`;
- `TEST_VERIFIED`;
- `BUILD_VERIFIED`;
- `BUNDLE_VERIFIED`;
- `PROPOSED_NOT_ACTIVATED`;
- `OWNER_DECISION_REQUIRED`;
- `NOT_RUN`.

---

## 15. DS-R2 exit gate

Recommend GREEN only if:

- one versioned authoritative metadata catalog exists;
- control and preview registries are static and deterministic;
- backend authorities satisfy DS-R1 without React dependencies;
- frontend factories are lazy and dormant;
- initial control families have exact compatibility behavior;
- headless control view models and semantic operations are proven;
- reset and atomic operation batches are deterministic;
- recipe-specific preset values are not invented globally;
- preview envelopes and fixtures are strict, synthetic, and private-safe;
- test-only loaders prove static lazy behavior;
- unknown keys/versions fail closed;
- DS-R1 remains green;
- production bundle/runtime behavior remains unchanged;
- no real recipe/Channel Hub integration occurs;
- DS-R3 receives stable interfaces for visual design and implementation.

Use YELLOW if:

- compound presets need a bounded DS-R1.1 contract extension;
- a loader/parity interface is safe but requires one named closure;
- one experimental control remains intentionally unavailable.

Use RED for:

- arbitrary module/code injection;
- registry metadata drift;
- private/live preview data;
- authority inference;
- production activation;
- Channel Hub collision;
- DS-R1 semantic regression;
- test fixtures entering production.

End with:

> **DS-R2 [GREEN|YELLOW|RED] — [concise evidence-backed reason]. The static control and preview registry foundation is [ready/not ready] for DS-R3 Claude Design and fixture-driven Studio implementation. No live Studio UI, real recipe registration, Channel Hub integration, Config Core write integration, Command/Creator integration, migration, deployment, or production mutation occurred.**

Stop after the report. DS-R2 does not authorize DS-R3.

