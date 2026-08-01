# Variant Layer — Global Verse Design Studio DS-R2 Static Control and Preview Registry Foundation Report

**Execution key:** `variant_layer_global_verse_design_studio_ds_r2_static_control_preview_registry_foundation`
**Date:** 2026-07-26
**Repository:** `/home/iamnaym0ri/projects/rora`
**Branch:** `main`
**Baseline commit:** `ec6dadd9ef8b8ced2d880b692550cc1124613305`
**Recommended verdict:** **YELLOW**
**Execution class:** dormant shared/frontend/backend registry foundation; no production activation

## 1. Executive verdict

DS-R2 implemented the complete static control and preview registry foundation
authorized by the brief:

- one React-free, browser/Node-safe, versioned metadata authority;
- exact backend key authorities derived from that catalog;
- dormant frozen frontend registry factories;
- fourteen headless control definitions, including the thirteen required
  families plus the DS-R1-required boolean family;
- strict control compatibility and bounded view models;
- DS-R1-revalidated set/delete operation generation;
- deterministic atomic operation batching;
- seven synthetic/test-only preview definitions;
- strict safe preview envelopes;
- deterministic synthetic fixtures;
- bounded preview view models;
- literal test-only lazy loader maps;
- typed public-safe diagnostics;
- production-entry and bundle isolation proof.

`SOURCE_VERIFIED` `CONTRACT_VERIFIED` `SCHEMA_VERIFIED`

The implementation passes:

- 40/40 DS-R2 focused checks;
- 61/61 DS-R1 predecessor checks;
- 1,208/1,208 adjacent regression checks;
- frontend lint for all new Studio paths;
- backend and new-file syntax checks;
- the current production frontend build;
- post-build bundle-marker isolation.

`TEST_VERIFIED` `BUILD_VERIFIED` `BUNDLE_VERIFIED`

The recommended verdict is YELLOW for one bounded, honest reason: DS-R1
schema `1.0.0` can validate an atomic batch of independently declared
properties, but it cannot declare a reviewed recipe-owned named preset or
bind the preset's permitted values to the contract hash. Named presets remain
unavailable with `preset_schema_unavailable`; section 11 contains the exact
DS-R1.1 proposal. No schema was changed opportunistically.
`PROPOSED_NOT_ACTIVATED`

The non-preset static foundation is ready for DS-R3A visual design and DS-R3B
fixture-driven local-only implementation. Named palette/theme preset UI must
remain absent until the DS-R1.1 proposal or an equivalent reviewed,
contract-hash-bound recipe descriptor is approved.

## 2. Baseline and dirty-worktree ownership

Before editing:

| Path/class | Baseline | Ownership treatment |
|---|---|---|
| `docs/parking.md` | modified | owner-owned; untouched |
| `docs/parking3.md` | modified and empty | owner-owned; untouched |
| `docs/parkingLot.md` | modified | owner-owned; untouched |
| repository-root `parking3.md` | untracked; contained the 1,069-line DS-R2 brief | read as intended brief; untouched |
| DS-R0 report | untracked | predecessor evidence; untouched |
| DS-R1 modules/tests/report | untracked | predecessor foundation; verified and minimally integrated |

The branch was `main` at
`ec6dadd9ef8b8ced2d880b692550cc1124613305`. No reset, clean, stash,
checkout, rebase, amend, broad stage, or owner-file normalization occurred.
`SOURCE_VERIFIED`

DS-R2 modified only:

- neutral shared Design Studio foundation modules;
- dormant Shape Contract registry adapters;
- DS-R1 synthetic authority wiring and isolation expectations;
- dormant frontend registries/test probes;
- focused tests;
- this report.

No current Channel Hub, account/profile, Config Core runtime, Creator,
Command, compiler, route, migration, or production entrypoint was edited.
`SOURCE_VERIFIED`

## 3. Sources read

Governing sources:

- `AGENTS.md`;
- the complete DS-R2 brief in repository-root `parking3.md`;
- `docs/variant-layer-docs/variantContext.md`;
- `docs/blueprint.md`;
- `docs/variant-layer/DECISIONS.md`;
- the complete DS-R0 report;
- the complete DS-R1 report.

DS-R1 source:

- every module under `backend-logic/verseArch/shapeContracts/`;
- `presentationOverridesSchema.js`;
- `presentationResolver.js`;
- `presentationDiagnostics.js`;
- all three DS-R1 suites;
- the complete DS-R1 synthetic fixture catalog.

Current architecture/reuse evidence:

- root/backend/frontend package and module settings;
- frontend Vite build and manual-chunk configuration;
- eager `blockPayload.js` registry posture;
- current frontend contract-test and bundle-isolation conventions;
- current Action Sheet/Command/Creator focus and control patterns;
- Switchboard adapter contracts, fixture factory/catalog, privacy,
  determinism, coverage, focus, harness, and bundle-isolation patterns;
- Switchboard presentation/runtime inventory, read-only;
- other recipe-owned presentation block inventory, read-only;
- Channel Hub account/profile policy and renderer inventory, read-only;
- Resource Core backend schemas/access/storage/moderation paths and frontend
  command/API picker patterns, read-only;
- current `rora-frontend/dist` posture.

`SOURCE_VERIFIED`

## 4. Pre-edit decisions

### 4.1 Neutral import boundary

**Decision:** use `.mjs` modules under `shared/designStudio/`.

This location is outside both application packages, imports neither side, and
is directly consumable by backend Node ESM and Vite/browser tooling. It has no
React, Node built-in, filesystem, environment, transport, database, clock,
timer, or random dependency. Backend never imports React; frontend never
imports backend production code. Tests may inject DS-R1 parsers.
`SOURCE_VERIFIED`

### 4.2 Single metadata authority

**Decision:** `shared/designStudio/registryCatalog.mjs` is the one metadata
authority.

Backend adapters and frontend factories consume validated catalog projections.
Canonical JSON parity proves that projections have not drifted. No generated
copy or hand-maintained second key list exists. `CONTRACT_VERIFIED`

### 4.3 Static loaders without backend React dependency

**Decision:** catalog entries contain stable `loaderKey` values only.

Backend key authorities inspect catalog metadata and never import frontend
loaders. Frontend loader maps use repository-owned literal `import("...")`
expressions. Shape Contracts cannot provide import paths. `CONTRACT_VERIFIED`

### 4.4 Registry/contract version binding

**Decision:** exact compatibility only:

| Coordinate | Supported value |
|---|---|
| catalog schema | `1.0.0` |
| Shape Contract schema | `1.0.0` |
| presentation capability | `1.0.0` |
| control registry | `1` |
| preview registry | `1` |
| individual entries | `1.0.0` |

Backend `contractRegistryAuthority`, control compatibility, and preview
compatibility require the exact coordinates. Unknown versions fail closed.
No range guessing or nearest fallback exists. `CONTRACT_VERIFIED`

### 4.5 Headless control behavior

Compatible behavior now includes:

- metadata lookup;
- kind/unit/scope/version compatibility;
- exact contract bounds/options projection;
- bounded view-model creation;
- DS-R1-injected normalization;
- DS-R1-injected local-draft revalidation;
- set/delete operation generation;
- reset-as-delete;
- deterministic last-input-wins duplicate collapse;
- atomic batch validation.

No visual React control, actor authority, endpoint, write, or mutation
transport was added. `CONTRACT_VERIFIED`

### 4.6 Safe preview behavior

Compatible behavior now includes:

- exact preview/recipe/surface/version checks;
- deterministic frame and state selection;
- synthetic target identity;
- deterministic bounded fixture generation;
- strict fixture-only provenance;
- validated resolved presentation/local draft/source diagnostics;
- recipe-safe profile fixture fields;
- bounded preview view-model creation.

No real recipe component, account transport, message transport, auth,
Resource URL, or live data is loaded. `CONTRACT_VERIFIED`

### 4.7 Test-only loader isolation

Literal probe mappings exist only inside the dormant frontend Studio tree and
return no loaders for production eligibility. Construction invokes no loader.
Tests explicitly opt into probes and invoke one exact mapping. The production
entry graph does not import any Studio module, and post-build scans contain no
probe markers. `BUNDLE_VERIFIED`

### 4.8 Compound operations

An atomic batch is represented as DS-R1 local-draft operations:

```js
{
  ok,
  atomic: true,
  persisted: false,
  batchKey,
  duplicateRule: "last_input_wins",
  operations,
  affectedProperties,
  diagnostics
}
```

Every operation independently revalidates through DS-R1. Unknown properties,
unsupported scopes, mixed scopes without explicit opt-in, and invalid values
reject the complete batch. `CONTRACT_VERIFIED`

### 4.9 Named recipe presets

Current DS-R1 can prove individual property/value/scope legality and the
atomicity of a proposed local batch. It cannot prove that a named preset is
recipe-owned, reviewed, allowed, versioned, or hash-bound. The global catalog
therefore invents no recipe values and returns
`preset_schema_unavailable`. Section 11 proposes DS-R1.1.
`PROPOSED_NOT_ACTIVATED`

### 4.10 Future real preview wrappers

A future recipe wrapper may import only a recipe-owned pure presentation
primitive. The wrapper receives the safe preview view model as props. Runtime
models, Axios/Supabase, polling, Realtime, authentication, Command handlers,
and mutation hooks stay outside the wrapper. `PROPOSED_NOT_ACTIVATED`

### 4.11 Reuse classification

Reusable logically:

- native select/range semantics;
- Creator swatch/segmented interaction concepts;
- current source/inherited/reset language;
- focus containment helpers;
- deterministic fixture and bundle-isolation patterns.

Not carried forward as the visual specification:

- current Action Sheet layout;
- current Creator visual composition;
- account `MediaPicker`;
- hard-coded per-recipe design sheets;
- eager `blockPayload.js` registration.

`SOURCE_VERIFIED`

### 4.12 Resource image boundary

`resource.image.v1` is cataloged and DS-R1-shape-compatible. It requires
`resourceCore.descriptorAuthority.v1`, which is deliberately unavailable in
DS-R2. A set operation returns `unsupported_control` with a typed inactive
authority reason; reset/delete remains describable. No Resource lookup or
signed URL is performed. `CONTRACT_VERIFIED`

## 5. Files changed

### Neutral shared authority and headless behavior

`shared/designStudio/`:

- `registryCatalog.mjs`;
- `registryDiagnostics.mjs`;
- `controlCompatibility.mjs`;
- `controlOperations.mjs`;
- `compoundOperations.mjs`;
- `controlViewModel.mjs`;
- `previewEnvelope.mjs`;
- `previewFixtureFactory.mjs`;
- `previewViewModel.mjs`.

### Dormant backend adapters

`backend-logic/verseArch/shapeContracts/`:

- added `registryCatalogProjection.js`;
- added `registryAuthorities.js`;
- updated `index.js` exports.

### DS-R1 synthetic integration

- `backend-logic/tests/fixtures/designStudioShapeContracts.mjs` now derives all
  four injected authorities from DS-R2 and uses canonical
  `resource.image.v1`;
- `backend-logic/tests/designStudioLogicalFoundationIsolation.mjs` recognizes
  the two new dormant backend modules and the dormant frontend tree while
  preserving production-entry isolation.

### Dormant frontend registry foundation

`rora-frontend/src/designStudio/registries/`:

- `controlRegistry.js`;
- `previewRegistry.js`;
- `staticControlLoaders.js`;
- `staticPreviewLoaders.js`.

`rora-frontend/src/designStudio/__fixtures__/`:

- fourteen lightweight control loader probes;
- six lightweight preview loader probes.

No JSX, CSS, route, mount, final control, or final preview component was
created.

### New focused suites

- `backend-logic/tests/designStudioRegistryAuthorities.mjs`;
- `backend-logic/tests/designStudioRegistryIsolation.mjs`;
- `rora-frontend/src/designStudio/__tests__/designControlRegistry.contract.mjs`;
- `rora-frontend/src/designStudio/__tests__/designPreviewRegistry.contract.mjs`.

## 6. Final registry topology

```text
shared/designStudio/registryCatalog.mjs
       |
       +-- metadata projection --> backend registryAuthorities.js
       |                              |
       |                              +-- controlKeyAuthority.has(...)
       |                              +-- previewKeyAuthority.has(...)
       |                              +-- rendererKeyAuthority.has(...)
       |                              +-- profilePayloadAuthority.supports(...)
       |                              +-- contractRegistryAuthority.supports(...)
       |
       +-- metadata projection --> frontend controlRegistry.js
       |                              |
       |                              +-- pure compatibility/view models
       |                              +-- explicit lazy loader call
       |
       +-- metadata projection --> frontend previewRegistry.js
                                      |
                                      +-- safe fixture/envelope/view model
                                      +-- explicit lazy loader call

DS-R1 parser injected into shared operation functions in tests/future boundary
```

The catalog dependency direction is neutral-to-consumer only. Current
production code imports none of it. `SOURCE_VERIFIED`

## 7. Authoritative metadata and parity strategy

`createDesignStudioRegistryCatalog` strictly validates:

- exact root and entry fields;
- stable keys;
- semantic versions;
- status vocabulary;
- value kinds;
- unit vocabulary;
- scope vocabulary;
- contract compatibility coordinates;
- declarative-only metadata;
- duplicate keys;
- renderer recipe bindings;
- profile payload viewers/fields;
- required/optional profile field overlap.

Definitions normalize into stable key order and are deeply frozen. Projections
are reparsed from declarative clones. `canonicalRegistryJson` compares
projections byte-for-byte. `assertRegistryCatalogParity` emits only
`catalog_parity_mismatch`. `CONTRACT_VERIFIED`

## 8. Control registry schema and catalog

Every control definition contains:

```text
key
version
status
mode
supportedValueKinds
supportedUnits
supportsScopes
compatibilityVersion
loaderKey
accessibilityContract
operationContract
contractCompatibility
requiredAuthorityHooks
testOnly
```

Catalog:

| Control key | DS-R1 kind | Units | Mode | Status/authority |
|---|---|---|---|---|
| `enum.segmented.v1` | enum | none | single | active |
| `enum.select.v1` | enum | none | single | active |
| `color.solid.v1` | color | none | single | active |
| `color.palette.v1` | color | none | compound-capable | active; named values recipe-owned |
| `typography.family.v1` | fontFamily | none | single | active |
| `typography.weight.v1` | fontWeight | none | single | active |
| `number.range.v1` | number | DS-R1 number units | single | active |
| `length.range.v1` | length | px/rem | single | active |
| `radius.range.v1` | length | px/rem | single | active |
| `spacing.range.v1` | length | px/rem | single | active |
| `shadow.preset.v1` | shadow | none | single | active |
| `resource.image.v1` | resourceImage | none | single | experimental; DS-R4 authority required |
| `inherit.reset.v1` | every DS-R1 kind | n/a | delete-only | active |
| `boolean.toggle.v1` | boolean | none | single | active DS-R1 compatibility support |

The additional boolean family is necessary because boolean is an exact DS-R1
value kind and the predecessor synthetic contract declares it. It does not
broaden the required catalog or activate UI. `SCHEMA_VERIFIED`

## 9. Compatibility matrix

Compatibility checks:

| Check | Behavior |
|---|---|
| unknown registry version | typed unsupported |
| key mismatch/unknown | typed unsupported |
| value kind | exact `supportedValueKinds` membership |
| numeric/length unit | exact sanctioned unit membership |
| selected scope | must be supported by family and declared by property |
| property bounds/options | copied exactly; never broadened |
| Shape Contract schema | exact `1.0.0` |
| presentation capability | exact `1.0.0` |
| contract registry version | exact `"1"` |
| production test-only entry | unavailable |
| deprecated entry | unavailable in production eligibility |
| Resource set | blocked without exact authority hook |
| actor authority | never inferred |

All required control families have positive and incompatible examples in the
focused suite. `TEST_VERIFIED`

## 10. Control view-model and operation contracts

The bounded control view model exposes:

- label/property/control keys and version;
- support and operation eligibility;
- current value/source/inherited truth;
- selected scope;
- local draft set/delete state;
- exact DS-R1 value constraints;
- declared allowed scopes;
- reset/batch capability;
- required/missing authority hooks;
- safe diagnostics;
- declarative operation availability.

It contains no React element, HTML, callback, actor, endpoint, client,
transport, or persistence authority. `CONTRACT_VERIFIED`

`generateControlOperation`:

1. resolves exact catalog/property/contract/scope compatibility;
2. blocks missing authority hooks for set;
3. constructs only DS-R1 `set` or `delete`;
4. injects the DS-R1 local-draft parser;
5. returns the parser's canonical operation;
6. returns no operation on any error.

Color canonicalization to uppercase, numeric bounds, Resource shape, scopes,
and property declaration are therefore DS-R1-owned, not reimplemented.
`TEST_VERIFIED`

## 11. Compound operation result and DS-R1.1 decision

### What works under DS-R1

DS-R1 can safely validate an atomic, non-persistent batch when:

- every property is independently declared;
- every value passes its property schema;
- every scope is independently declared;
- default batches use one exact scope;
- mixed scopes require explicit caller opt-in;
- duplicate coordinates use reviewed
  `last_input_wins` before DS-R1 parsing;
- DS-R1 determines final deterministic order.

Unknown properties, invalid values, mixed scopes without opt-in, and malformed
operations invalidate the entire batch. `TEST_VERIFIED`

### What DS-R1 cannot express

Schema `1.0.0` has no normative place for:

- named preset identity/version;
- recipe ownership;
- reviewed preset values;
- preset-to-surface compatibility;
- preset-to-scope compatibility;
- contract-hash lifecycle;
- deprecation/upgrade metadata.

Therefore a global palette/theme name cannot be proven recipe-owned. DS-R2
returns `preset_schema_unavailable` and invents no values.
`PROPOSED_NOT_ACTIVATED`

### Exact DS-R1.1 proposal

Add an optional strict `presentation.compoundPresets` region in a reviewed
Shape Contract schema successor:

```js
{
  presetKey,
  version,
  labelKey,
  controlKey,                 // must be compound_capable
  surfaceKey,
  allowedScopes,              // subset of declared property scopes
  entries: [{
    propertyKey,              // independently mutable on surface
    value                     // validates through that property valueSchema
  }],
  compatibility: {
    introducedIn,
    deprecatedIn
  }
}
```

V1.1 constraints:

- same surface and same selected scope only;
- no concrete group/entity IDs;
- at least two unique properties;
- every entry independently declared and mutable;
- values normalized during contract sealing;
- unique preset key/version;
- deterministic entry ordering;
- preset participates in contract hash;
- no product logic, paths, callbacks, CSS, HTML, or renderer code;
- current-rules upgrade/rollback posture;
- no direct persistence or actor authority.

Cross-surface named presets should remain unsupported until an explicit
multi-target scope model exists. This proposal requires captain/owner review;
DS-R2 does not modify DS-R1. `OWNER_DECISION_REQUIRED`

## 12. Preview registry schema and catalog

Every preview definition contains:

```text
key
version
status
recipeCompatibility
surfaceCompatibility
contractCompatibility
loaderKey
fixtureKey
supportedFrames
supportedStates
supportedTargetKinds
privacyContract
transportContract
testOnly
```

Catalog:

| Preview | Kind |
|---|---|
| synthetic channel node | recipe/surface-specific |
| synthetic Verse shell | recipe/surface-specific |
| synthetic profile card | profile-surface |
| synthetic minimal canvas | non-channel recipe |
| generic typography specimen | global specimen |
| generic palette/surface specimen | global specimen |
| unsupported/missing preview | honest failure fixture |

All previews and renderer definitions are test-only. No real recipe identity
or production renderer is registered. `SCHEMA_VERIFIED`

Frames:

- desktop;
- tablet;
- phone;
- `zoom_200`.

States:

- default;
- selected;
- unread;
- empty;
- loading;
- error;
- unsupported.

Definitions may support exact subsets. `CONTRACT_VERIFIED`

## 13. Safe preview envelope

Schema version is `1.0.0` with exact root regions:

```text
binding
surfaceKey
synthetic target
validated resolvedPresentation
validated localDraft
propertySourceDiagnostics
deterministic fixture
frameKey
stateKey
fixture provenance
preview metadata
```

The parser requires:

- exact six-coordinate contract binding;
- exact preview key/version/registry version;
- exact recipe/surface compatibility;
- exact frame/state/target compatibility;
- synthetic root and resolved target IDs;
- fixture-only marker and matching fixture key/seed/frame/state/target;
- DS-R1-shaped resolved result and local draft;
- matching resolved binding;
- strict plain JSON;
- bounded nodes, depth, arrays, strings, and 64 KiB canonical size.

It rejects:

- actor/user/member IDs;
- auth/session/cookie/token/secret/password;
- email values;
- URL schemes;
- raw/signed URLs;
- database/route/service/client objects;
- Supabase/Axios fields;
- Command/mutation handlers;
- functions;
- timers/randomness/clock/transport shapes;
- cycles and unbounded arrays.

`CONTRACT_VERIFIED` `TEST_VERIFIED`

## 14. Fixture factory

`makePreviewFixture` implements the authorized interface and accepts:

```js
{
  fixtureKey,
  seed,
  stateKey,
  frameKey,
  targetKind,
  previewDefinition
}
```

Behavior:

- selects only a repository-owned literal fixture builder;
- validates exact definition compatibility;
- accepts a bounded stable synthetic seed;
- invokes the pure builder twice;
- compares canonical byte output;
- enforces a 16 KiB fixture bound;
- deeply freezes the result.

Fixtures contain no current time, random value, filesystem read, network,
storage, or private content. Profile fixtures contain only:

- `display_name`;
- synthetic avatar Resource key;
- bounded `bio`.

`TEST_VERIFIED`

## 15. Loader-map design

The catalogs expose stable loader identities such as:

```text
loader.color.solid.v1
loader.synthetic.channel.nodePreview.v1
```

The dormant frontend maps contain only literal expressions:

```js
() => import("../__fixtures__/controls/colorSolidProbe.mjs")
```

No template import, contract path, URL, glob, runtime compilation, or fallback
recipe import exists.

Production construction returns an empty map. Tests explicitly pass
`includeTestProbes: true`. Registry construction does not call a loader.
Explicit `load(key)`:

1. resolves an exact registry entry;
2. resolves its exact loader key;
3. invokes only that loader;
4. verifies the module-reported loader key;
5. rejects missing/mismatched loaders.

The unsupported preview intentionally has no loader. `TEST_VERIFIED`

## 16. Backend authority adapters

`createDesignStudioRegistryAuthorities` returns frozen factory-owned adapters:

```js
controlKeyAuthority.has(key, valueSchema)
previewKeyAuthority.has(key, recipeKey, surfaceKey)
rendererKeyAuthority.has(key, recipeKey)
profilePayloadAuthority.supports(contractKey, version, fields)
contractRegistryAuthority.supports(contract)
```

The first four satisfy DS-R1's exact injected interfaces. The fifth provides
the DS-R2 exact registry-version gate without changing DS-R1 schema or parser
interfaces.

No singleton is created by the adapter module. No existing backend production
file imports it. Production eligibility excludes every synthetic preview,
renderer, and profile payload. `CONTRACT_VERIFIED`

## 17. Frontend registry factories

`createDesignControlRegistry` and `createDesignPreviewRegistry`:

- require a validated catalog projection;
- require exact registry version;
- expose deterministic `list`, exact `get`, compatibility `supports`, and
  explicit async `load`;
- return frozen registries/results;
- use no React;
- invoke no loader during construction;
- expose no endpoint, actor, mutation, auth, or transport;
- support injected test loader maps;
- reject unknown keys and loader mismatches.

No current frontend entrypoint imports either factory. `SOURCE_VERIFIED`

## 18. Registry/version compatibility

Compatibility binds:

- contract `controlRegistryVersion`;
- contract `previewRegistryVersion`;
- catalog versions;
- individual entry semantic versions;
- exact Shape Contract schema;
- exact presentation capability version;
- exact recipe and surface for previews.

Unknown or incompatible coordinates produce typed unsupported outcomes.
There is no nearest-version, first-recipe, archived, or real-recipe fallback.
Only the affected control/preview is disabled by factory lookup/compatibility.
No Apply path exists. `CONTRACT_VERIFIED`

## 19. Typed diagnostics

Stable DS-R2 codes:

```text
unknown_registry_version
unknown_control_key
unknown_preview_key
incompatible_value_kind
incompatible_unit
incompatible_scope
incompatible_contract_version
unsupported_control
unsupported_preview
loader_unavailable
loader_key_mismatch
test_only_entry_in_production_eligibility
invalid_operation_generation
invalid_operation_batch
preset_schema_unavailable
invalid_preview_envelope
invalid_fixture
fixture_privacy_violation
nondeterministic_fixture
transport_side_effect_violation
catalog_parity_mismatch
```

Public forms expose stable code/message and bounded key/reason coordinates
only. They omit stack, path, input body, fixture internals, concrete target
identity, and cause. `CONTRACT_VERIFIED`

## 20. Synthetic catalog

Synthetic recipe identities remain:

- `test_chat.synthetic_channel_recipe`;
- `test_canvas.synthetic_minimal_recipe`.

The one catalog contains only synthetic preview/renderer/profile identities.
No current recipe identity is present. The synthetic channel fixture now uses
DS-R2 authorities rather than ad hoc sets, establishing semantic parity
between DS-R1 contract parsing, backend adapters, and frontend registry
projection. `TEST_VERIFIED`

## 21. Tests, commands, and results

### DS-R2 focused

| Command | Result |
|---|---:|
| `node backend-logic/tests/designStudioRegistryAuthorities.mjs` | 9/9 |
| `node rora-frontend/src/designStudio/__tests__/designControlRegistry.contract.mjs` | 12/12 |
| `node rora-frontend/src/designStudio/__tests__/designPreviewRegistry.contract.mjs` | 9/9 |
| `node backend-logic/tests/designStudioRegistryIsolation.mjs` | 10/10 |

Total DS-R2: **40 passed, 0 failed**. `TEST_VERIFIED`

### Syntax and lint

| Command | Result |
|---|---|
| `node --check` over shared, Shape Contract, frontend Studio, and test JS/MJS | pass |
| `npm --prefix backend-logic run check:syntax` | pass |
| `npx --prefix rora-frontend eslint rora-frontend/src/designStudio` | pass |
| scoped trailing-whitespace scan | pass |

`TEST_VERIFIED`

### Build

`npm --prefix rora-frontend run build`:

- Vite `6.4.3`;
- 2,220 modules transformed;
- build completed successfully;
- no Design Studio or probe chunk emitted.

The current CSS minifier emitted two pre-existing syntax warnings from comment
text in the existing CSS bundle input. DS-R2 created no CSS and changed no
build-reachable source. The existing large-chunk advisory also remains.
`BUILD_VERIFIED`

## 22. DS-R1 regression

| Suite | Result |
|---|---:|
| Shape Contract foundation | 27/27 |
| presentation resolver | 22/22 |
| logical foundation isolation | 12/12 |

Total DS-R1: **61 passed, 0 failed**. `TEST_VERIFIED`

DS-R1 semantics remain unchanged:

- schema `1.0.0`;
- override/draft schema `1`;
- resolver version;
- target authority;
- exact binding;
- base-to-draft precedence;
- reset deletion;
- hash/status/freeze rules;
- declarative boundary.

The only DS-R1 test-fixture integration change replaces ad hoc registry key
sets with DS-R2 authorities and canonicalizes the Resource control key.
`CONTRACT_VERIFIED`

## 23. Adjacent regression

The same bounded floor recorded by DS-R1 was rerun:

| Existing contract | Result |
|---|---:|
| builder catalog/compiler consistency | 99/99 |
| builder catalog contract | 591/591 |
| Config Core offline | 104/104 |
| resolver/translator/provider | 31/31 |
| canonical provider | 29/29 |
| runtime projection | 12/12 |
| mutation registry | 17/17 |
| recipe-instance helpers | 35/35 |
| Channel Hub presentation selection | 8/8 |
| Channel Hub account manifest | 10/10 |
| Channel Hub account patch | 11/11 |
| Channel Hub serialization/privacy | 24/24 |
| Switchboard backend adapter schema | 14/14 |
| Switchboard fixture validity | 12/12 |
| Switchboard fixture coverage | 12/12 |
| Switchboard fixture determinism | 12/12 |
| Switchboard fixture privacy/authority | 12/12 |
| Resource private storage | 27/27 |
| Resource Core backend | 125/125 |
| Resource moderation/access | 23/23 |

Total adjacent: **1,208 passed, 0 failed**. `TEST_VERIFIED`

Pure Config Core/recipe-instance tests used dummy offline Supabase environment
coordinates exactly as in DS-R1. They constructed clients but made no network
or database request. Expected negative-path logger output in Resource tests
does not represent a failed assertion.

Combined focused + predecessor + adjacent result:
**1,309 passed, 0 failed**.

## 24. Bundle and isolation proof

Post-build suites prove:

- current frontend production source imports no Studio registry;
- current backend production source imports no registry authority;
- current Config Core imports no registry;
- Creator and Command import no registry;
- Channel Hub and account/profile paths import no registry;
- no real recipe is registered;
- no Studio route/mount exists;
- no JSX or CSS was added;
- production loader maps are empty;
- loader construction invokes no import;
- test probe files contain no React/transport/mutation code;
- `dist` contains no:
  - `DS_R2_CONTROL_PROBE__`;
  - `DS_R2_PREVIEW_PROBE__`;
  - `synthetic_channel_recipe`;
  - synthetic DS-R2 fixture key.

`BUNDLE_VERIFIED`

## 25. Security and adversarial matrix

| Threat | Result |
|---|---|
| contract supplies component path | rejected by schema; no path field |
| arbitrary dynamic import | no template/nonliteral import |
| unknown key/version | fail closed |
| wrong recipe/surface preview | fail closed |
| test-only production eligibility | unavailable |
| bounds/enum broadening | exact DS-R1 descriptor preserved |
| scope inference | selected scope must be declared |
| actor authority inference | absent/false |
| direct durable mutation | no writer/transport |
| invalid operation | no operation emitted |
| undeclared batch property | entire batch invalid |
| mixed scope batch | invalid unless explicitly enabled |
| global named preset values | unavailable; no values invented |
| private/live preview identity | synthetic prefix required |
| auth/session/token/client fixture | rejected |
| URL/email/signed Resource data | rejected |
| nondeterministic fixture | double-build canonical comparison |
| unbounded fixture/envelope | hard bounds |
| profile private field | absent; safe fields only |
| Resource set without DS-R4 authority | blocked |
| probe production bundle leak | post-build scan passes |

`TEST_VERIFIED`

## 26. Deviations and audit mismatches

### Repository-truth path mismatch

The user named `docs/parking3.md`; that tracked dirty file is currently empty.
The complete DS-R2 brief exists in the pre-existing untracked repository-root
`parking3.md`. The root brief was read and executed. Neither owner file was
edited. `SOURCE_VERIFIED`

### Bounded topology deviation

The suggested topology used generic `shared`/frontend module examples.
Neutral modules use `.mjs` because the repository-root package does not
declare ESM, while both consuming packages do. `.mjs` preserves one source
without adding a package-level module-mode file. Architecture is unchanged.

### Boolean family addition

The required list omitted a boolean control even though DS-R1's closed value
schema and synthetic fixture include boolean. `boolean.toggle.v1` was added as
the minimal honest DS-R1 compatibility family. No real UI or recipe uses it.

### Named preset closure

Atomic batches are implemented; named recipe-owned presets remain unavailable
pending DS-R1.1. This is a dependency boundary, not a fabricated completion.

### Build warning audit mismatch

The production build passes but reports two existing CSS-minifier warnings
and existing large-chunk advisories. DS-R2 changed no CSS/build entry. These
were not fixed because they are unrelated.

## 27. Findings by severity and status

### Critical

None.

### High

None.

### Medium

**PARTIALLY FIXED / OWNER_DECISION_REQUIRED:** named recipe-owned
multi-property presets require DS-R1.1 or an equivalent reviewed descriptor.
Direct atomic multi-property batches are fixed and tested; named preset UI
must remain absent.

### Low

**DEFERRED:** production control/preview components and real recipe wrappers
do not exist. DS-R3 may implement fixture-driven visual boundaries only.

**DEFERRED:** Resource set authority remains inactive until DS-R4.

**AUDIT MISMATCH:** current production build retains existing CSS warnings.

### Fixed

- one catalog authority;
- catalog parity;
- backend key adapters;
- frontend frozen factories;
- exact compatibility;
- initial headless controls;
- DS-R1-revalidated operations;
- deterministic reset/batches;
- safe preview envelope;
- deterministic fixtures;
- test-only static loaders;
- typed diagnostics;
- source/build isolation.

## 28. Migration/no-migration result

No migration was necessary or authorized.

No SQL file was created or changed. No production database was read or
written. No table, function, policy, grant, Config Core document version,
route, writer, flag, or environment was changed. `SCHEMA_VERIFIED`

## 29. Residual risks

- Registry metadata proves compatibility, not actor authority.
- DS-R1 operation validation proves shape, not future Apply authority.
- Resource descriptors still require same-Verse/access/moderation/rendition
  proof in DS-R4.
- Alpha/composed contrast remains a DS-R1 fail-closed concern.
- Real recipe preview wrappers could accidentally import transports; DS-R3B
  must retain source/bundle tests.
- Future production loader maps must replace probes and keep literal imports.
- Catalog evolution requires reviewed exact version changes; no compatibility
  fallback exists.
- DS-R1.1 preset approval remains outstanding.

None activates production behavior in DS-R2.

## 30. Exact Claude Design DS-R3A handoff

Claude Design may design one global, fixture-only Studio composition using
these stable logical interfaces:

- `createDesignControlRegistry`;
- `createDesignPreviewRegistry`;
- `createControlViewModel`;
- `createPreviewViewModel`;
- exact metadata fields documented above.

Binding visual direction:

- global overlay;
- available contract-declared choices/sections on the right;
- selected choice shows its registry preview above;
- compatible controls appear below the preview;
- contract/catalog determine what appears;
- preview is visibly labeled fixture-only.

Required DS-R3A states:

- supported/unsupported control;
- supported/unsupported/missing preview;
- clean/dirty/reset/invalid local draft;
- inherited source;
- default/selected/unread/empty/loading/error/unsupported;
- desktop/tablet/phone/200%-zoom;
- long labels/options;
- keyboard-only and screen-reader semantics;
- reduced motion;
- Resource control authority-inactive;
- named preset unavailable.

Prohibited design assumptions:

- no live Channel Hub values;
- no real recipe registration;
- no Account/Profile content editing;
- no account `MediaPicker`;
- no actor authority;
- no Apply/dry-run;
- no layout/permissions/membership/behavior;
- no custom fonts/gradients/arbitrary CSS;
- no invented preset values;
- no reuse requirement that forces current Action Sheet layout.

DS-R3A output is a reviewed visual specification only. It must identify
focus entry/containment/return, responsive recomposition, control error
association, fixture labeling, and unsupported-state copy.
`PROPOSED_NOT_ACTIVATED`

## 31. Exact Claude Code Opus 5 DS-R3B implementation handoff

After DS-R3A acceptance, DS-R3B may:

1. implement a local-only dormant Studio shell under
   `rora-frontend/src/designStudio/`;
2. consume catalog projections and frozen frontend factories;
3. consume only synthetic/test definitions;
4. use the shared control/preview view models;
5. keep local drafts non-persistent;
6. use test eligibility and literal loaders;
7. implement accepted responsive/a11y states;
8. add a dedicated test harness entry that is excluded from production;
9. prove one control/preview chunk loads at a time;
10. retain post-build probe/synthetic marker exclusion.

DS-R3B must not:

- import backend DS-R1 production modules into frontend runtime;
- connect a current production route/entrypoint;
- register Command/Creator;
- register Channel Hub or another real recipe;
- import Channel Hub runtime/transports;
- create Apply/dry-run/network calls;
- infer actor/target/Resource authority;
- implement named presets;
- change the catalog without reviewed DS-R2 compatibility;
- change Config Core or Shape Contract schema.

If browser-side operation parsing is required, DS-R3B must either:

- continue using a dependency-injected browser-safe validator projection from
  the one DS-R1 schema authority; or
- keep operation construction test-owned and defer production browser
  generation.

It must not duplicate the DS-R1 parser by hand.
`PROPOSED_NOT_ACTIVATED`

## 32. Channel Hub polish confirmation

No backend/frontend Channel Hub, Switchboard component/CSS, Switchboard
runtime, account/profile component, recipe default, presentation selector, or
owner polish ledger was edited.

No real Channel Hub control, preview, renderer, profile payload, base value,
mutable property, or Shape Contract was registered. Every channel-like
identity remains explicitly synthetic and test-only. `SOURCE_VERIFIED`

## 33. No-commit/no-push/no-deploy/no-production statement

No commit, push, pull request, deployment, migration, SQL execution,
production read/write, production operation, flag change, environment change,
Command/Creator integration, Studio route/mount, Config Core integration,
Resource access call, or private-data query occurred.
`PROPOSED_NOT_ACTIVATED`

> **DS-R2 YELLOW — one authoritative catalog, 40/40 focused checks, 61/61 DS-R1 checks, 1,208/1,208 adjacent regressions, exact static loaders, strict synthetic previews, and post-build isolation are proven; only named recipe-owned compound presets require the bounded DS-R1.1 descriptor above. The static control and preview registry foundation is ready for DS-R3 Claude Design and non-preset fixture-driven Studio implementation, while named preset UI remains blocked. No live Studio UI, real recipe registration, Channel Hub integration, Config Core write integration, Command/Creator integration, migration, deployment, or production mutation occurred.**
