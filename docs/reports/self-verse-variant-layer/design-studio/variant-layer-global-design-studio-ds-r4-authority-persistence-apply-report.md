# Variant Layer — Global Verse Design Studio — DS-R4 Authority, Persistence, and Apply Report

**doc_key:** `variant_layer_global_verse_design_studio_ds_r4_authority_persistence_apply_report`

**Date:** 2026-07-28

**Executor:** Codex 5.6 Sol · one continuous execution · three internal passes

**Binding brief:** `docs/parking3.md`

**Predecessors:** DS-R0 recon · DS-R1 logical foundation GREEN · DS-R2 registry
foundation GREEN · DS-RP synthetic Channel Hub preset proof GREEN · DS-R3 global
overlay GREEN

---

## 1. Executive verdict

> **DS-R4 GREEN.**

The global Design Studio now has a production-shaped, authenticated authority and
persistence boundary without activating a real recipe. A server-issued, active-owner
descriptor is the only Command entry. Bootstrap re-verifies an exact frozen Shape
Contract binding. Dry-run is zero-mutation. Apply delegates one CAS- and
idempotency-protected canonical mutation to Config Core, which remains the sole
configuration/history/outbox owner. Target and Resource checks are server-owned and
batched. Rollback revalidates Design Studio concerns under current binding, target,
Resource, and semantic rules. Runtime projection exposes semantic values only and is
absent for ineligible recipes.

The production Shape Contract registry is intentionally and exactly empty. No current
real recipe instance has a Design Studio binding, no current real Verse receives a
Studio command, and no real target adapter is registered. The production build contains
one sanctioned lazy Studio chunk but no synthetic contract, preset, target, Resource,
harness, probe, or fixture identity.

No migration was needed or created. No live production row was read or mutated. No
deployment, migration application, commit, or push occurred.

---

## 2. Baseline and dirty-worktree ownership

| Item | Value |
| --- | --- |
| Branch baseline | `main` |
| HEAD | `ec6dadd9ef8b8ced2d880b692550cc1124613305` — `canonical ID` |
| HEAD after DS-R4 | unchanged |

The worktree already contained the DS-R0/R1/R2/RP/R3 source, evidence, reports, owner
briefs, and unrelated owner working notes. Those files were preserved. In particular,
the existing dirty owner files `docs/parking.md`, `docs/parking3.md`,
`docs/parkingLot.md`, `docs/variant-layer/DECISIONS.md`, top-level `parking3.md`, and
the Channel Hub design ledger were not rewritten for DS-R4.

No reset, checkout, stash, clean, rebase, amend, or destructive worktree operation was
performed.

---

## 3. Mandatory-source read and conflict order

Before editing, the execution read the complete DS-R4 brief through EOF and all
mandatory repository sources named by it:

- `AGENTS.md`, the Variant Layer context/blueprint and complete `DECISIONS.md`;
- DS-R0, DS-R1, DS-R2, DS-RP, and DS-R3 reports and the approved DS-R3 blueprint;
- every shared/backend Shape Contract, presentation schema/resolver, registry, fixture,
  frontend Studio, Studio test, and Studio browser source;
- Config Core schema, resolver, provider, writer, mutation registry, history,
  invalidation, rollback, migrations, security proofs, and PostgreSQL harness;
- recipe-instance identity, Verse entry/state, Command, owner membership/auth,
  Resource Core, and Channel Hub presentation-selection authorities.

Conflict order followed the brief: current owner direction, approved blueprint,
`AGENTS.md`/locked architecture, executable repository truth, decisions, predecessor
reports, then older prose.

---

## 4. Pre-edit integration map and disposition

| Concern | Existing owner | DS-R4 disposition |
| --- | --- | --- |
| Canonical configuration | Config Core `verse_configs.config` | **Reuse and narrowly extend** with one exact typed region |
| Revision/CAS/idempotency | Config Core RPC chain | **Reuse unchanged** |
| History and outbox | `verse_config_revisions` / `verse_events` | **Reuse**, add bounded server-owned concern metadata |
| Rollback | Config Core D-024 current-rule rollback | **Extend** with a Design Studio concern validator |
| Invalidation | Config Core event and realtime owner | **Reuse** after commit; replay suppresses duplicate broadcast |
| Recipe eligibility | active `verse_recipe_instances` identity | **Extend** with an exact optional binding reader; write no real binding |
| Shape lifecycle | frozen source registry | **New production registry boundary**, deliberately empty |
| Display order | Shape Contract declaration | **Versioned successor** `1.2.0`; preserve `1.0.0/1.1.0` bytes |
| Command entry | universal runtime Command provider | **Extend** with one server-descriptor-gated command |
| Target authority | recipe/generic backend authorities | **New generic interface/factory**; no real recipe adapter |
| Resource authority | Resource Core | **Reuse** stable IDs and visibility policy; no URL persistence |
| Runtime styling | recipe renderer | **New semantic projection boundary**; no CSS projection and no real adapter |
| Studio UI | DS-R3 overlay | **Activate persistence states** behind one lazy runtime host |
| Creator | existing Creator flow | **Defer and keep isolated** |
| Real Channel Hub contract/profile/polish | owner post-DS-R4 sequence | **Explicitly defer** |

### 4.1 Final authority flow

```text
authenticated Recipe State request
  -> owner check
  -> empty/exact production Shape Contract registry
  -> active membership + active recipe instance + canonical config
  -> exact six-coordinate instance binding
  -> server Design Studio Command descriptor
  -> lazy runtime bootstrap
  -> local validated draft
  -> server target + Resource validation
  -> zero-write dry-run
  -> explicit review confirmation
  -> one Config Core mutation RPC
       -> CAS + idempotency
       -> config + revision + event + runtime projection atomically
  -> existing invalidation boundary
```

---

## 5. Pass 1 — eligibility, read model, durable owner, and order

### 5.1 Exact production lifecycle registry

`productionContractRegistry.js` accepts only an exact active recipe instance whose
`runtime_flags.designStudio` has schema version 1 and one exact six-coordinate binding:

- archetype key;
- recipe key;
- recipe version;
- Shape Contract schema version;
- presentation capability version;
- contract hash.

The resolved source contract must be frozen, non-test, canonical-eligible,
new-instance-eligible, exact-versioned, and supported by production registry
authorities. There is no first-recipe, nearest-version, archived, legacy, synthetic, or
hash fallback.

The shipped singleton is:

```js
createProductionShapeContractRegistry([])
```

The empty-registry fast path returns no descriptor before any Verse, membership,
recipe-instance, or Config Core read.

### 5.2 Owner-only private read boundary

The server requires all of the following on every Bootstrap, Target, Dry-run, and Apply
request:

- authenticated server actor identity;
- existing, non-predefined Verse;
- exact Verse owner;
- active owner membership;
- active recipe instance;
- exact eligible contract binding;
- canonical Config Core authority;
- compatible config/resolver/recipe identity.

Client role labels, payload actor IDs, recipe keys, flags, or browser snapshots never
grant authority. Responses are private/no-store. Public typed errors contain no stack,
SQL, raw request, contract body, Resource URL, or private identity data.

### 5.3 Durable owner decision: no migration

Config Core already stores canonical configuration as bounded JSONB and already owns
revision history, idempotency, outbox events, rollback, runtime projection stamping,
and invalidation. A schema migration would have duplicated or bypassed that owner.

DS-R4 therefore added an exact optional `presentationOverrides` envelope:

```json
{
  "schemaVersion": 1,
  "encoding": "shape-canonical-json-chunks-v1",
  "chunks": ["..."]
}
```

The Design Studio boundary owns strict decoding into the existing fractional
presentation document. Config Core continues to canonicalize only its existing
integer/string domain. The envelope is exact-keyed, chunk/count/byte bounded, included
in config/effective hashes, and cannot be written through the generic owner patch
registry. Dry-run runs current Config Core L0 validation so it cannot approve a
candidate that Apply would reject for capacity.

Existing configs without the region retain identical canonical bytes and hashes.

### 5.4 Versioned display order

Shape Contract `1.2.0` adds optional normative `surfaceOrder`. It may contain each
declared surface once; unknown and duplicate keys fail closed. Omitted declared
surfaces remain available after the reviewed prefix.

The original `1.1.0` switchboard contract remains byte/hash-identical:

`sha256:da1dbaa098a29b568f081eb4c48515a86e72f2faf7250bc3d0c8281c004275ec`

The ordered `1.2.0` successor is:

`sha256:0df085ae6cf10b3034d812caf7e0bac108a8f4250ca945baf06c9bb10b8eb33a`

---

## 6. Pass 2 — targets, Resources, dry-run, Apply, history, and rollback

### 6.1 Target authority

The generic target factory owns Verse/surface targets and exposes a registration
boundary for recipe-owned group/entity adapters. It enforces:

- actor and exact Verse passed to every adapter;
- declared surface/scope/entity kinds only;
- exact requested group/entity identity in the validated context;
- active targets only;
- bounded labels, IDs, page size, and result shapes;
- cursors bound to Verse ID, contract hash, surface, version, and offset;
- one batch resolution call for all unique dynamic scopes in a draft.

No real Channel Hub or other recipe target adapter was registered.

### 6.2 Resource Core delegation

`resource.image.v1` stores only its validated stable Resource descriptor. The server
reuses Resource Core visibility evaluation and requires an active same-Verse image in
clean moderation state. It never returns or persists a signed URL, public URL, storage
path, object key, or rendition URL.

Up to 128 draft operations produce at most two bounded Resource model pages (100 IDs per
page), not one read per property. Duplicate Resource IDs are fetched once and projected
back in operation order.

The production Resource picker remains honestly unavailable because no eligible real
contract requests it. The authority hook itself is complete and tested.

### 6.3 Dry-run

Dry-run:

- exact-validates binding, expected revision, operations, scopes, values, targets, and
  Resource descriptors;
- reconstructs the current durable presentation document;
- applies the whole operation batch atomically in memory;
- evaluates dependencies and contrast through the real resolver;
- validates the resulting Config Core candidate and capacity;
- returns bounded affected-surface/target/property counts, diagnostics, digest, and
  review state;
- calls no writer, writes no history/event, and emits no invalidation.

### 6.4 Apply

Apply repeats every authoritative check. It never trusts the previous dry-run response.
The client supplies only its exact binding, expected revision, validated semantic
operations, and stable UUID idempotency key.

The server:

1. rebuilds the candidate from the expected base revision;
2. validates target, Resource, dependency, contrast, and capacity authority;
3. encodes the canonical presentation document;
4. compiles a fresh numeric-Verse runtime projection;
5. calls the existing Config Core `applyMutation` once with mutation class `previewed`;
6. writes `/presentationOverrides`, one revision, one internal event, and the projection
   through the existing atomic RPC;
7. records bounded concern metadata: exact binding, counts, affected surfaces, and
   presentation digest;
8. emits through the existing optional realtime invalidation owner only after a
   non-replayed commit.

Same actor/Verse/key/payload replays the original revision. Key/payload mismatch rejects.
Stale revision rejects. Two concurrent writes on one revision have one winner.

### 6.5 Current-rule rollback

Config Core remains the rollback owner. Its current-rule orchestration now calls a
bounded Design Studio concern validator whenever either current or target configuration
contains the presentation region. Before committing, the adapter rechecks:

- active owner membership;
- current exact recipe-instance contract binding;
- target config identity and strict canonical document;
- every target through the batch authority;
- every Resource through Resource Core;
- semantic resolution under the current contract, including dependencies.

The resulting safe concern summary is attached to Config Core rollback impact metadata.
Unknown, stale, removed, foreign, unregistered, or incompatible presentation state fails
before the rollback RPC.

---

## 7. Pass 3 — Command, runtime, Apply UX, and production isolation

### 7.1 Sole launcher and lazy runtime

Recipe State exposes `design_studio: null` by default. Owners receive a descriptor only
from the server eligibility service. The universal Command runtime provider creates
`design:studio` only from that exact descriptor; a client role alone creates nothing.

Command opens one full-screen overlay host. The host lazily imports
`DesignStudioRuntime.jsx`, so normal navigation does not load the Studio chunk. Creator
has no Studio route, flag, mount, or control.

### 7.2 Runtime controller

The runtime:

- bootstraps once per authorized generation with an abort signal;
- rechecks the live binding against the server bootstrap;
- parses the sealed browser snapshot structurally but never treats it as server
  authority;
- loads targets only when a surface is demanded;
- aborts old bootstrap/target requests and suppresses stale generation responses;
- owns no local/session storage, polling, random timer, or Supabase client;
- reloads on conflicts without auto-merging;
- keeps local draft state on dry-run, network, rate-limit, target, Resource, and
  dependency failures.

### 7.3 Apply interaction

The DS-R3 overlay now supports:

- clean/invalid/offline Apply disabling;
- zero-write server review;
- explicit confirmation with affected scope counts;
- stable UUID reuse across the Apply attempt;
- accepted and replay-safe success;
- revision conflict with reload;
- calm rate-limit/dependency/offline states;
- local draft preservation on failure;
- a focus-trapped review dialog where Escape cancels review rather than closing or
  discarding the Studio;
- exact command-launcher focus restoration after close.

The isolated DS-R3 fixture still says `APPLY · AUTHORITY REQUIRED` and has no persistence
path.

### 7.4 Semantic runtime boundary

`projectRuntimePresentation` returns only contract-bound semantic property values.
It emits no CSS, class name, arbitrary property name, URL, or mutation handle. Ineligible
recipes, legacy lanes, predefined Verses, and unavailable contracts return `null`, so
all current real runtime behavior remains unchanged.

---

## 8. Query and performance posture

Within accepted document/operation caps, dependency calls do not scale per property.

| Operation | Fixed/bounded authority calls |
| --- | --- |
| Empty production registry descriptor | zero model reads |
| Eligible descriptor/bootstrap | one ownership, membership, active-instance, and current-config read |
| Target page | eligibility reads plus one bounded adapter page |
| Dry-run | eligibility reads, one unique-scope target batch, zero to two Resource pages, zero writer calls |
| Apply | dry-run authority bounds, one builder-state read, optional one historical-base read for replay handling, one Config Core mutation RPC |
| Rollback concern | one instance/membership pair, one target batch, zero to two Resource pages, then existing rollback RPC |

The disposable PostgreSQL proof ran actual `EXPLAIN (FORMAT JSON)` predicates and
confirmed:

- `verse_configs_pkey` for current config;
- `verse_config_revisions_unique_rev` for exact historical revision;
- `verse_config_revisions_idem_uidx` for replay;
- `verse_events_verse_idx` for latest Verse event.

No index or migration was needed.

Recommended future operational thresholds after a real recipe is deliberately
activated:

- alert when bootstrap or dry-run p95 exceeds 500 ms;
- alert when Apply p95 exceeds 1 s excluding client confirmation time;
- alert on sustained dependency-unavailable responses above 1%;
- review conflict rates above 5% and idempotency misuse above 0.1%;
- record only aggregate call counts/latency and typed denial category, never bodies,
  URLs, tokens, SQL, or private profile data.

---

## 9. Production activation proof

| Gate | Evidence |
| --- | --- |
| Real registry | exact empty array |
| Current instance bindings | no production writer or real recipe binding |
| Current commands | zero because registry fast path returns `null` |
| Real target adapters | none |
| Real renderer projection adapters | none |
| Channel Hub contract | not built, frozen, registered, or stamped |
| Production bundle | one lazy Studio chunk |
| Synthetic bundle content | marker scan returned zero matches |
| Harness | not a Vite production input and absent from `dist` |
| Environment activation | no Studio environment toggle |
| Creator | no integration |

The production marker scan checked the DS-R2/DS-R3 probes, harness names, synthetic
recipe identities, synthetic preset identity, and fixture-only copy marker. All were
absent.

---

## 10. Verification ledger

### 10.1 Design Studio

- All backend DS-R1/R2/RP/R3/R4 Node suites: **230 passed**.
- Final DS-R4 disposable PostgreSQL proof: **8 passed**.
- All frontend Studio/descriptor contract suites: **95 passed**.
- Combined Design Studio Node/PostgreSQL floor: **333 passed, 0 failed**.
- Full DS-R3 browser/evidence/a11y/responsive plus DS-R4 Apply run:
  **101 passed**.
- Focused post-audit DS-R4 Apply rerun: **6 passed**.
- Evidence regeneration: 33 DS-R3 frames plus accessibility assertions;
  see the [recipe-era archive pointer](../../../RECIPE_ERA_ARCHIVE.md), whose manifest
  maps the original DS-R3 evidence index and frames.

The browser floor covered desktop 1440/1280, tablet 1024/768, phone 390/320, 200% zoom,
reduced motion, keyboard-only flows, focus containment/return, axe checks, review,
confirmation, replay, conflict, rate-limit, and offline states.

### 10.2 Config Core

Green regression included:

- offline contract: **104 passed**;
- resolver/translator/provider: **31 passed**;
- model query contract: **6 passed**;
- Phase 3 operations including disposable PostgreSQL poller: **16 passed**;
- Config Core PostgreSQL proof: **134 passed**;
- D-024 rollback PostgreSQL proof: **12 passed**;
- Gate M security matrix PostgreSQL proof: **19 passed**;
- canonical provider, admin patch, D-023 authority, client invalidation, mutation
  registry, operational hardening, projection, shadow parity, worker health, writer
  cutover, and recipe-instance helpers: all green.

### 10.3 Command, Recipe/Verse, Resource, and Channel Hub

- Universal Command registry/provider: **153 passed**.
- Recipe-instance helpers: **35 passed**.
- Builder catalog/compiler/preview consistency: **746 passed**.
- Resource Core backend privacy/moderation/core/cleanup: **187 passed**.
- Owner Config mutation controller: **9 passed**.
- All non-PostgreSQL Channel Hub backend presentation/account/runtime/security suites:
  **377 passed**.
- Channel Hub fixture/Switchboard frontend contract floor: **249 passed**.

These unchanged-neighbor suites prove no Channel Hub presentation selection, account,
security, Switchboard runtime, Resource behavior, or builder/compiler behavior changed.

### 10.4 Build, lint, syntax, and isolation

- Production Vite build: **passed**, 2,288 modules transformed.
- Lazy artifact emitted: `DesignStudioRuntime-*.js` and scoped CSS.
- Production isolation/anti-hardcoding suite: **12 passed**.
- Synthetic marker scan of `dist`: **zero matches**.
- Targeted DS-R4 ESLint: **0 errors, 0 warnings**.
- Wider touched/DS lint: **0 errors**; existing Fast Refresh and large
  `verseNav.jsx` hook warnings remain warnings only.
- Backend/shared `node --check`: **passed**.
- `git diff --check` for `backend-logic`, `rora-frontend`, and `shared`: **passed**.

The Vite build still reports two pre-existing CSS parser warnings caused by unrelated
comments containing wildcard-like custom-property text. They did not fail the build and
were not modified under this brief.

---

## 11. Security/adversarial result

The required matrix is covered by the DS-R4 service/HTTP/browser suites plus Config Core
and Resource security proofs:

- unauthenticated: 401;
- inactive/nonmember/member-not-owner/client-role spoof: no command and direct denial;
- foreign/nonexistent/predefined/pinned-legacy/missing-instance: unavailable without
  content leak;
- draft/deprecated/test-only/wrong-version/wrong-hash contract: unavailable;
- browser snapshot or request binding tamper: server rejects;
- unknown property/value/scope/product-logic coordinate: zero write;
- invalid/foreign/removed target: zero write;
- URL/path Resource descriptor: schema rejects;
- foreign/denied/moderated Resource: zero write;
- dependency/contrast/capacity failure: explicit failure and zero write;
- replay: one result and one write;
- idempotency mismatch: reject;
- concurrency: one winner;
- stale revision: conflict;
- dry-run: zero mutation;
- failed transaction: no partial config/history/event;
- ineligible runtime projection: absent.

Anonymous/authenticated PostgreSQL roles cannot execute the Config Core writer; service
role cannot directly mutate Config Core tables or call private helpers; history/event
tables remain append-only.

---

## 12. Findings, deviations, and residual risk

### Fixed

- Exact server eligibility, descriptor, binding, and bootstrap boundary.
- Config Core typed presentation persistence without changing the integer canonical
  domain.
- Versioned display order without changing existing hashes.
- Zero-write dry-run and atomic Apply with CAS/idempotency.
- Bounded history metadata, rollback concern revalidation, and existing invalidation.
- Actor-scoped target batching and Verse/contract-bound cursors.
- Resource Core visibility/moderation delegation and batched stable-ID checks.
- Lazy Command integration, Apply UX, stale-response suppression, and semantic runtime
  projection.
- Production bundle transition with synthetic isolation.

### Partially fixed

None inside the authorized DS-R4 scope.

### Intentionally deferred

- Any real frozen Shape Contract and any real instance binding.
- Channel Hub hands-on polish, recipe-owned profile implementation, final mutable-value
  ledger, real contract construction/review/freeze, tokenization, real target adapter,
  runtime adapter, and live Studio certification.
- A production Resource browser/picker until a real eligible contract requests
  `resource.image.v1`.
- Creator integration.
- Operational dashboards; only future thresholds are recommended.

### Audit mismatches

- DS-R2/DS-R3 isolation tests originally encoded their then-correct “no live Studio
  boundary/no production Studio chunk” posture. Their assertions were narrowly updated
  for DS-R4’s authorized transition: exactly one server boundary and one lazy frontend
  host are now allowed, while every synthetic and real-recipe prohibition remains.
- Full-worktree `git diff --check` reports existing trailing blank-line findings in
  owner brief/parking files. Scoped implementation paths pass. Those owner files were
  preserved.
- The two existing Vite CSS comment warnings remain outside DS-R4.

Residual risk is intentionally concentrated at the future real-recipe activation gate:
the first production contract must receive independent owner review, production preview
and renderer catalog entries, a recipe-owned target/runtime adapter, and newly stamped
instance bindings. The empty registry makes accidental early activation fail closed.

---

## 13. Future Channel Hub handoff

After this GREEN report, the owner’s separate sequence remains:

1. hands-on Channel Hub visual polish;
2. recipe-owned profile implementation;
3. final owner-approved mutable-value ledger;
4. construct and review the real Channel Hub Shape Contract;
5. freeze/tokenize it only after approval;
6. add reviewed production preview/renderer and target/runtime adapters;
7. register the exact contract;
8. stamp exact bindings only on intentionally eligible instances;
9. perform live Channel Hub Studio certification;
10. deploy through the normal reviewed release process.

Nothing in DS-R4 performs or pre-approves those steps. The DS-RP synthetic switchboard
contract and preset catalog are proof fixtures, not the real Channel Hub contract.

---

## 14. Deployment and rollback posture

There is no DS-R4 migration to apply and no production data prerequisite. A future code
deployment may ship the empty-registry machinery safely: it produces no real command
and no runtime change.

Future real activation must be a separate reviewed change. If that change is rolled
back, remove the registry entry/new binding writer and leave Config Core history
intact. Existing presentation revisions remain append-only, and Config Core rollback
continues to fail closed unless the exact current contract/target/Resource concern
validator succeeds.

---

## 15. Final stop statement

**DS-R4 GREEN — authenticated server authority, Config Core persistence, zero-write
dry-run, atomic revision/idempotency-protected Apply, current-rule rollback, batched
target/Resource delegation, lazy Command integration, and semantic runtime boundaries
are implemented and certified while the exact production contract registry remains
empty. The global Design Studio now has complete authenticated authority, Config Core
persistence, dry-run/Apply, revision/idempotency protection, target/Resource delegation,
Command integration, and runtime projection boundaries. No unfinished real
recipe—including Channel Hub—was frozen or activated. Channel Hub hands-on polish,
recipe-owned profile implementation, final mutable ledger, real Shape Contract freeze,
tokenization, and live Studio certification remain intentionally deferred to the
owner’s post-DS-R4 sequence. No deployment, production mutation, migration application,
commit, or push occurred.**
