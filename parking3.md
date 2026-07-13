RORA VARIANT LAYER
PHASE 3 — RESOLVER, LEGACY BRIDGE, LIVE CUTOVER, AND INVALIDATION
COMPLETE SINGLE-EXECUTION BRIEF

Executor: Claude Code / Opus
Phase type: production activation and controlled migration
Target execution: one complete phase, including live migrations and live eligible-Verse backfill

Binding architecture:
docs/blueprint.md

Binding decisions:
docs/variant-layer/DECISIONS.md
D-001 through D-022

Persistent context:
docs/variant-layer-docs/variantContext.md

Required report:
docs/reports/self-verse-variant-layer/
phase-03-resolver-legacy-cutover-invalidation-report.md

Required doc_key:
variant_layer_phase_03_resolver_cutover_report

Binding prior verdicts:

- Phase 0: GREEN
- Phase 1: GREEN
- Phase 2A: GREEN
- Phase 2B: GREEN
- Phase 2C: GREEN
- Overall Phase 2: GREEN

==================================================
1. PHASE PURPOSE
==================================================

Phase 3 activates the Config Core foundation built in Phase 2.

At Phase 3 close:

- every eligible, recipe-identified Self-Verse uses canonical configuration;
- the nine PINNED_LEGACY Self-Verses remain safely on the legacy lane;
- predefined Verses remain behaviorally isolated;
- Resolver v1 computes effective configuration deterministically;
- legacy builder_config is translated through one pure canonical bridge;
- existing canonical Verse mutations flow through Config Core;
- all three builder_config writer classes obey the single-writer rule;
- the compiler consumes canonical or translated-canonical input, never raw merged sources;
- persisted effective_hash represents resolver output rather than stored owner intent;
- compiled runtime projection remains synchronized with accepted configuration;
- current Command Panel design and behavior controls continue working but become revisioned;
- new old-Creator Verses are initialized safely through Config Core with legacy_open;
- recipe migration cannot bypass Config Core;
- canonical Verses are database-protected from direct builder_config writes;
- Realtime invalidation tells open clients when their configuration is stale;
- one durable polling-worker foundation can consume Verse events safely;
- a versioned drift job detects unauthorized legacy-source changes;
- per-Verse fallback remains available;
- current product behavior remains semantically unchanged.

This is the first phase that migrates real Self-Verses and changes live configuration authority.

The migration must be controlled per Verse, parity-gated, resumable, and independently recoverable.

==================================================
2. SINGLE-EXECUTION OPERATING RULE
==================================================

This brief is intended to complete Phase 3 in one execution.

Use internal gates:

Gate A — Fresh truth and migration design
Gate B — Resolver/bridge implementation
Gate C — Offline and ephemeral proof
Gate D — Production schema installation and shadow parity
Gate E — Cutover-compatible code activation
Gate F — Per-Verse live canonicalization
Gate G — Writer/compiler/invalidation verification
Gate H — Drift, fallback, production soak, and final report

Continue automatically from one gate to the next when its requirements pass.

Do not stop merely because:

- a phase-owned production migration must be applied;
- a phase-owned live backfill must run;
- production schema compatibility requires a bounded correction;
- an in-scope implementation bug is found;
- a test exposes an ordinary logic error;
- a route or reader lives at a different path than earlier recon reported;
- a migration must be made idempotent;
- production grants differ from vanilla PostgreSQL defaults;
- a safe retry is needed after an atomic rollback;
- one Verse must be re-evaluated after a correctable parity bug.

Fix ordinary in-scope problems, rerun the affected gate, log every deviation, and continue.

Stop only for the explicit safety and architecture conditions in this brief.

==================================================
3. STANDING PRODUCTION AUTHORIZATION
==================================================

D-021 applies.

The product owner authorizes, during this execution:

- Phase 3 production schema migrations;
- Config Core RPC evolution;
- production resolver-support schema;
- database single-writer enforcement;
- event cursor RPC installation;
- production-compatible backend changes;
- phase-assigned live canonicalization of eligible Self-Verses;
- phase-assigned compiled projection updates;
- Phase 3 event and invalidation installation;
- phase-assigned builder_config writer cutover;
- phase-assigned drift and fallback infrastructure;
- production verification and bounded zero-residue smoke tests.

A second routine approval checkpoint is not required.

This authorization does not permit:

- guessing a recipe for PINNED_LEGACY Verses;
- migrating predefined Verses;
- destructive removal of builder_config;
- deletion of legacy compiled payloads;
- schema contraction belonging after Phase 11;
- recipe Shape Contracts;
- Layout Profile registries;
- alternative layouts;
- real relationship-contract choices;
- capability delegation;
- Creator v2;
- Command Panel v2;
- Resource marketplace/federation;
- Rora Support expansion;
- unrelated production changes;
- architectural deviations.

==================================================
4. MANDATORY CONTEXT INGESTION
==================================================

Read in order:

1. docs/variant-layer-docs/variantContext.md
2. docs/blueprint.md
3. This Phase 3 brief.
4. docs/variant-layer/DECISIONS.md
5. Phase 0 Variant Layer recon report.
6. Phase 0 Resource/Rora Support recon report.
7. Phase 1 compatibility report.
8. Phase 1 closure report.
9. Phase 2A Config Core report.
10. Phase 2B production migration closure report.
11. Phase 2C helper privilege closure report.
12. All Phase 2 Config Core migrations.
13. All Phase 2 Config Core modules and tests.
14. The complete exact-path builder_config inventory.
15. Repository AGENTS.md and relevant local instructions.
16. Current compiler, preview, Command Panel, Creator, recipe migration, authentication,
    Realtime, worker/job, deployment, and database conventions.
17. Current git status, branch, HEAD, and diff.

Before acting, acknowledge:

- the blueprint governs architecture;
- DECISIONS.md contains binding amendments;
- the repository and production database govern implementation truth;
- this brief governs Phase 3 scope;
- all architectural deviations must be reported rather than silently decided;
- live migration and assigned backfill are authorized;
- no eligible Verse may be cut over without its own parity proof;
- no Verse may ever be writable through canonical and legacy paths simultaneously.

==================================================
5. CURRENT BINDING SYSTEM TRUTH
==================================================

Reconfirm rather than blindly assume:

- production PostgreSQL is currently 17.6;
- Config Core is installed in production;
- verse_configs currently contains zero rows at Phase 3 start;
- verse_config_revisions currently contains zero rows;
- verse_events currently contains zero rows;
- event_consumer_cursors currently contains zero rows;
- all Config Core internal helpers are isolated under D-022;
- service_role can execute only the three approved Config Core wrappers;
- current Config Core routes are disabled;
- current ID-first primitive is disabled;
- current Self-Verse classification is expected to be:
  - 16 MODERN_DIRECT;
  - 9 PINNED_LEGACY;
  - 4 PREDEFINED_REGRESSION_ONLY;
- all seven recipe keys are represented among eligible Verses;
- verses.verse_id is the canonical Verse-scoped identity;
- Config Core uses bigint-compatible Verse references;
- W-1, W-2, and W-3 remain active builder_config writers at Phase 3 start;
- compiler/runtime still rely on legacy input paths;
- no Shape Contract or Layout Profile registry exists yet.

If counts changed because legitimate new Verses were created after Phase 2, classify them using the
accepted Phase 1 rules.

Do not force the expected number 16 if production truth has legitimately changed.

Every new row must become one of:

- eligible recipe-identified Self-Verse;
- PINNED_LEGACY;
- PREDEFINED_REGRESSION_ONLY;
- INCONSISTENT requiring repair.

Report the fresh counts.

==================================================
6. NON-GOALS
==================================================

Phase 3 must not build:

- recipe Shape Contracts;
- recipe polish;
- Recipe Runtime Models;
- layout adapters;
- Layout Profile registry;
- alternative layouts;
- real relationship contract envelopes beyond legacy_open;
- capability delegation;
- administrator or moderator configuration authority;
- Command Panel v2;
- Creator v2;
- participation-policy product controls;
- member notices UI;
- purge implementation;
- Resource inter-Verse communication expansion;
- Rora Support expansion;
- user-pack marketplace;
- Scale/revenue controls.

Phase 3 preserves current product meaning while replacing its configuration foundation.

==================================================
7. CAPTAIN INVARIANTS
==================================================

The following are binding implementation invariants.

--------------------------------------------------
7.1 Eligible migration boundary
--------------------------------------------------

Only recipe-identified Self-Verses may receive canonical configuration.

PINNED_LEGACY:

- remain config-authority legacy;
- retain their legacy runtime lane;
- receive no guessed recipe;
- receive no canonical Layout Profile;
- receive no relationship inference;
- remain operational through explicit compatibility code;
- require a future explicit recovery migration.

Predefined:

- receive no Config Core configuration;
- retain existing runtime and configuration behavior;
- remain regression-only;
- must not be routed through Self-Verse mutation authority.

--------------------------------------------------
7.2 Single-writer enforcement
--------------------------------------------------

For every Verse:

- canonical authority means all configuration writes go through Config Core;
- legacy authority means legacy configuration remains the writer;
- no request may write both builder_config and canonical config;
- no consumer may merge canonical config and builder_config.

Add database enforcement preventing UPDATE of verses.builder_config when an associated
verse_configs row has config_authority='canonical'.

The enforcement must:

- allow legitimate PINNED_LEGACY writes;
- allow legacy rows not yet canonicalized during a resumable rollout;
- reject direct canonical-Verse builder_config changes with a typed authority error;
- be installed before live canonicalization;
- be tested against Supabase production grants and existing W-1/W-2/W-3 behavior.

--------------------------------------------------
7.3 Config hash and effective hash
--------------------------------------------------

D-018 remains binding:

- config_hash hashes stored canonical intent;
- effective_hash hashes Resolver v1 output;
- they must never be substituted for one another;
- effective_hash becomes required for canonical Verse rows after Phase 3 migration;
- Resolver input versions must participate deterministically in effective output;
- same effective input produces the same effective_hash.

Phase 3 must evolve the mutation/init/rollback transaction so effective_hash is written atomically
with the accepted canonical mutation.

Do not update effective_hash asynchronously after committing configuration.

--------------------------------------------------
7.4 Database-sourced truth and idempotency
--------------------------------------------------

D-019 remains binding:

- before_config comes from the locked database row;
- idempotency lookup occurs before CAS;
- replay does not duplicate revisions or events;
- conflicting reuse is rejected;
- actor identity is server-derived;
- transaction-owned Verse/revision identifiers override event descriptors.

If RPC signatures change to accept effective_hash or projection data, update:

- request fingerprints;
- exact-signature grants;
- helper isolation;
- ephemeral Supabase-default-grant parity;
- production verification;
- all callers.

--------------------------------------------------
7.5 Runtime projection consistency
--------------------------------------------------

No accepted canonical mutation may leave the active runtime semantically inconsistent with its
accepted canonical configuration.

Before a mutation commits:

1. Resolve the candidate canonical configuration.
2. Compile or produce the candidate runtime projection.
3. Prove the candidate can be represented by the current runtime.
4. Only then commit canonical configuration.

The accepted configuration, effective_hash, revision, event, and required compiled projection
update must be transactionally coherent.

The executor must inspect current compiled_payload persistence and implement one of these
architecture-preserving forms:

- update the derived compiled projection in the same Config Core transaction; or
- prove that the active runtime reads/resolves canonical configuration directly and does not
  depend on a stale persisted projection.

Do not leave a known window where canonical config says one thing while the active runtime serves
a different configuration.

Stamp or associate the derived projection with:

- configRevision;
- effectiveHash;
- payloadVersion or existing projection-version field.

compiled_payload remains derived output, never configuration authority.

If repository truth makes same-transaction projection persistence impossible, stop and report
the exact consistency problem rather than inventing dual authority.

--------------------------------------------------
7.6 Fallback semantics
--------------------------------------------------

Distinguish:

1. Runtime fallback:
   serve the last-known-good compiled projection if a derived projection cannot load.

2. Authority fallback:
   change a Verse from canonical back to legacy authority during an emergency.

Runtime fallback may not make builder_config writable.

Authority fallback must:

- be explicitly operator-controlled;
- pause configuration mutations during transition;
- preserve the canonical revision history;
- restore a proven legacy snapshot or explicitly use the preserved cutover baseline;
- never silently discard post-cutover canonical owner changes;
- emit an internal audit event;
- remain exceptional and tested.

Do not pretend authority flipback is safe after owner mutations unless the reverse/fallback
semantics are genuinely proven.

--------------------------------------------------
7.7 No public internal helpers
--------------------------------------------------

D-022 remains binding for every new Phase 3 database function.

Every internal helper must revoke execution from:

- PUBLIC;
- anon;
- authenticated;
- service_role.

Only intentional SECURITY DEFINER backend wrappers may grant service_role execution.

==================================================
8. GATE A — FRESH TRUTH AND CUTOVER RECON
==================================================

Before implementation, produce a current execution map.

Inspect:

- all three builder_config writers;
- every production reader of builder_config;
- current compiler invocation and persistence;
- current builder preview path;
- current Command Panel mutation request/response contract;
- current designProfile sender behavior;
- current behaviorOverrides sender behavior;
- current dryRun behavior;
- current retry/idempotency behavior;
- current Verse creation transaction and visibility timing;
- current recipe migration transaction;
- current compiled_payload writer and payload_version behavior;
- current runtime fallback behavior;
- current deployment/runtime topology;
- whether an old backend process could continue writing builder_config after repository changes;
- current Supabase Realtime usage;
- private-channel authorization support;
- current frontend subscription and refetch patterns;
- current worker/job scheduler;
- current polling/cursor conventions;
- current production migration mechanism;
- current rollout-flag conventions;
- current log/alert mechanism;
- current database trigger conventions.

Explicitly determine:

1. Whether a continuously running production backend exists.
2. How cutover-compatible code reaches that backend.
3. Whether live backfill could occur while an old writer process remains active.
4. How to ensure writer-compatible code is active before authority flips.
5. How current runtime reads compiled_payload.
6. Whether projection must update atomically with canonical config.
7. How current Creator exposes a Verse before all creation steps complete.
8. How current recipe migration handles partial failure.
9. Whether current Realtime infrastructure supports private Verse-scoped broadcasts.
10. How scheduled jobs run in the actual environment.

If live canonicalization would occur while an old production process can still write builder_config,
stop. Do not rely only on the new database trigger as normal operating behavior; it is a final
safety net, not a substitute for deploying compatible code.

==================================================
9. GATE B — RESOLVER V1
==================================================

Build a pure, deterministic Resolver v1.

--------------------------------------------------
9.1 Inputs
--------------------------------------------------

Resolver v1 inputs must be explicit and versioned:

- platform constraints actually backed today;
- archetype/catalog identity;
- canonical Verse configuration;
- legacy_open relationship contract;
- current recipe-instance truth;
- reserved canonical Layout Profile identifier as a compatibility identifier only;
- current backed Design Profile/design values;
- current backed Mode value;
- current supported overrides;
- real service/entitlement constraints where they currently exist;
- resolver version;
- translator version where legacy input is involved.

Do not invent Shape Contracts, Layout registries, real relationship envelopes, or future
entitlements.

--------------------------------------------------
9.2 Outputs
--------------------------------------------------

Resolver v1 returns:

- effective configuration;
- effective capabilities appropriate to current owner-only configuration enforcement;
- resolved current design values;
- current Mode;
- canonical compatibility layout identifier;
- normalized overrides;
- relationshipContractKey;
- participationPolicy;
- origin provenance;
- activeClamps[];
- feature availability entries with machine-readable reasons;
- resolverVersion;
- deterministic effective_hash.

At Phase 3:

- activeClamps is normally empty unless a real platform constraint exists;
- no fake clamp may be emitted;
- no real L3 capability delegation is claimed;
- no Layout slot disposition is fabricated;
- no L2 recipe-contract enforcement is claimed.

--------------------------------------------------
9.3 Validation level
--------------------------------------------------

Active validation layers at Phase 3:

- L0 — canonical schema validation;
- L1 — relationship structure/envelope validation.

Only legacy_open is valid for migrated existing Verses and Verses created through the old Creator.

legacy_open:

- is a permit-all compatibility superset;
- may not reject or clamp behavior that currently works;
- is not selectable as a future Creator v2 option;
- does not infer from privacy/governance;
- is migration-only;
- is one-way away from legacy_open when real contracts arrive.

L2 and L3 remain inactive.

Unknown real relationship keys must fail explicitly until Phase 8 provides them.

--------------------------------------------------
9.4 Determinism
--------------------------------------------------

Prove:

- same inputs produce byte-identical canonical resolver output;
- same output produces identical effective_hash;
- reordered object keys do not change the hash;
- unsupported nondeterministic values are rejected;
- timestamps are not silently inserted into hashed output;
- activeClamps ordering is deterministic;
- availability-reason ordering is deterministic;
- resolver output contains no request-local or viewer-private content unless explicitly scoped.

==================================================
10. PURE LEGACY TRANSLATION BRIDGE
==================================================

Build one versioned, pure:

builder_config + recipe-instance/current manifest truth
→ canonical configuration

translation function.

It must never write.

--------------------------------------------------
10.1 Translation responsibilities
--------------------------------------------------

For eligible existing Verses:

- identity:
  - use accepted Phase 1 identity precedence;
  - recipe instance remains strongest;
  - reject conflicts;
- relationshipContractKey:
  - always legacy_open;
- participationPolicy:
  - preserve current effective participation behavior;
  - use the permit-all compatibility representation where no backed legacy value exists;
  - do not infer a restrictive policy;
- recipeModeKey:
  - preserve the current recipe Mode verbatim;
- layoutProfile:
  - use the recipe’s reserved `<recipeKey>.canonical` identifier;
  - treat it as compatibility metadata only until Phase 6;
- designProfile:
  - preserve backed current designProfile/design tokens;
  - use current recipe/compiler defaults where values are absent;
- origin:
  - translate known legacy recipe variants into the accepted origin preset key/version;
  - unknown values remain explicit legacy provenance;
  - never invent a modern preset;
- overrides:
  - normalize backed behaviorOverrides;
  - preserve semantics;
  - reject unsupported identity mutation;
- schema and contract versions:
  - use explicit current versions;
- provenance:
  - identify translator version and legacy source without exposing private content.

--------------------------------------------------
10.2 Versioning
--------------------------------------------------

Assign a translator version.

Revision 1 impact/provenance must record:

- translator version;
- resolver version;
- source classification;
- legacy source hash;
- parity contract version;
- canonicalization timestamp outside hashed config;
- original recipe identity source;
- origin translation result.

Do not place operational timestamps inside hashed canonical config.

--------------------------------------------------
10.3 Pinned compatibility
--------------------------------------------------

PINNED_LEGACY runtime may use translation only where translation can preserve behavior without
inventing recipe identity.

If recipe-aware canonical translation is impossible:

- remain on the explicit legacy runtime path;
- do not generate a fake config;
- do not assign a canonical layout;
- do not call apply_verse_config_init.

==================================================
11. CANONICAL READ PROVIDER AND COMPILER BRIDGE
==================================================

Introduce one authority-aware configuration provider.

Conceptual behavior:

if Verse has config_authority='canonical':
    read canonical config only
    resolve it
    compile/use effective result

else if Verse is eligible legacy during rollout:
    translate builder_config to canonical shape
    resolve translated shape
    compile/use effective result without writing

else if Verse is PINNED_LEGACY:
    use explicit pinned legacy compatibility lane

else if Verse is predefined:
    preserve predefined behavior outside Config Core

Rules:

- no consumer merges builder_config into canonical config;
- canonical rows never fall through to builder_config for config decisions;
- translated legacy is an input adapter, not a second authority;
- compiled_payload remains derived;
- payload_version is not configRevision;
- recipe-instance snapshot remains recipe identity/drift truth;
- predefined logic is untouched.

Migrate compiler-facing and preview-facing readers that require Phase 3 cutover, including the
Phase 1 high-risk list.

Readers intentionally deferred to Phase 9 may remain only if:

- they are authority-aware;
- they cannot write canonical fields incorrectly;
- canonical Verses receive values from resolver/compiled projection rather than raw builder_config;
- pinned legacy behavior remains functional.

==================================================
12. EFFECTIVE-HASH AND RPC EVOLUTION
==================================================

Evolve Config Core transaction functions so canonical rows have effective_hash atomically.

Likely affected operations:

- apply_verse_config_mutation;
- apply_verse_config_rollback;
- apply_verse_config_init;
- internal transaction core;
- request fingerprint;
- Node Config Core model/service;
- production verifier;
- ephemeral Supabase-parity harness.

Requirements:

- effective hash comes from trusted Resolver v1 output;
- actor/client cannot supply it directly;
- service computes it from resolver output;
- fingerprint includes effective intent;
- replay verifies the same effective intent;
- config and effective hashes are stored distinctly;
- rollback resolves the restored candidate again;
- initialization resolves before commit;
- effective_hash has valid SHA-256 format;
- accepted mutations cannot leave effective_hash NULL;
- Phase 2 rows do not exist, so no existing NULL-row repair is required before backfill;
- all exact-signature grants are recreated correctly;
- D-022 revocations cover every new/internal function;
- Supabase default privileges are modeled and verified.

Use a new Phase 3 corrective/expansion migration. Do not rewrite production history as though the
new RPC signature existed in Phase 2.

Update the clean-install baseline where appropriate, but apply only the new Phase 3 delta migration
to the already-installed production database.

==================================================
13. COMPILED PROJECTION CONSISTENCY
==================================================

Before live backfill, freeze the actual runtime projection contract.

The parity field list must include at minimum:

- manifest archetype identity;
- manifest recipe identity;
- recipe version;
- runtime defaults;
- default surface;
- routes;
- region policy;
- block kinds;
- navigation inputs;
- design tokens;
- current capability flags;
- supported behavior overrides;
- Mode;
- Resource surface declarations already present;
- setup state required by current runtime;
- any field current sharing/re-entry depends upon.

Byte equality is not required where timestamps/restamps differ.

Semantic equality is required.

For every candidate mutation/backfill:

1. Build translated/canonical candidate.
2. Resolve candidate.
3. Compile candidate.
4. Compare required projection semantics.
5. Commit config/effective hash/projection/revision/event coherently.

If compiled projection is stored in verses.compiled_payload, ensure it is revision-associated and
cannot be overwritten by a stale compile.

A stale projection write must be rejected.

No runtime should receive a projection whose associated configRevision is older than the current
canonical revision unless explicitly serving last-known-good fallback with a visible internal
pending/error state.

==================================================
14. SHADOW PARITY HARNESS
==================================================

Build a resumable, read-only shadow migration harness before any live authority flip.

For every eligible live Verse:

1. Reclassify.
2. Capture aggregate-safe source metadata.
3. Read:
   - recipe instance;
   - legacy builder_config;
   - existing compiled payload;
   - payload version;
   - current runtime defaults;
   - current active surface;
   - supported design and behavior fields.
4. Compute legacy source hash.
5. Translate to canonical.
6. Run L0.
7. Run L1 legacy_open.
8. Resolve.
9. Compute config_hash.
10. Compute effective_hash.
11. Compile a shadow projection.
12. Compare the frozen semantic parity field list.
13. Record PASS or exact mismatch.
14. Perform no writes.

The harness must be:

- idempotent;
- resumable;
- recipe-aware;
- safe for private data;
- capable of rerunning one Verse or one recipe;
- capable of producing aggregate reports without private payloads;
- incapable of auto-mapping unknown identity.

Produce golden proof for:

- all seven recipe keys;
- every eligible live input set;
- known legacy variants;
- unknown legacy provenance;
- missing optional design fields;
- Mode preservation;
- behaviorOverrides preservation;
- legacy_open behavior neutrality.

Do not store private live configs in committed fixtures.

Use hashes, redacted structural summaries, or synthetic equivalents.

==================================================
15. CUTOVER-COMPATIBLE CODE ORDERING
==================================================

Before canonicalizing a single live Verse, ensure all active code paths tolerate both authority
states during the rollout.

Required order:

1. Install Phase 3 schema/RPC/trigger changes.
2. Install resolver and translation code.
3. Install authority-aware compiler/config provider.
4. Cut W-1/W-2/W-3 code into authority-aware routing.
5. Install Realtime/poller foundations.
6. Prove all legacy Verses still behave normally.
7. Ensure compatible code is active wherever production writes can occur.
8. Only then begin per-Verse canonicalization.

During rollout:

- config row absent/legacy → legacy-authorized behavior;
- config row canonical → Config Core only;
- pinned legacy → explicit legacy path;
- predefined → isolated existing path.

If a continuously running old backend process remains capable of raw builder_config writes, do not
flip live authority until it has been replaced, disabled, or database-blocked with expected
application handling.

==================================================
16. W-1 ADMIN CONFIG PATCH CUTOVER
==================================================

Rewrite updateVerseAdminConfig so authority determines the path.

--------------------------------------------------
16.1 Canonical Verse
--------------------------------------------------

For canonical authority:

- read canonical config and current revision;
- validate owner;
- classify mutation;
- translate existing request fields into canonical paths;
- resolve candidate;
- compile candidate;
- produce honest impact data;
- call Config Core;
- do not write builder_config;
- do not directly write compiled projection outside the approved coherent transaction;
- return revision, hashes, effective result, and stable existing response fields.

Mutation classification:

- backed bounded design changes → instant;
- behaviorOverrides → transactional;
- identity changes → migration only;
- unsupported fields → explicit rejection;
- instant controls commit on release, not drag tick.

--------------------------------------------------
16.2 Legacy/PINNED_LEGACY Verse
--------------------------------------------------

For legacy authority:

- preserve current legacy behavior;
- do not create canonical config implicitly;
- do not merge sources;
- pinned legacy remains on the compatibility lane;
- log/measure use for sunset planning without exposing private values.

--------------------------------------------------
16.3 dryRun
--------------------------------------------------

dryRun must:

- perform translation/normalization;
- run L0/L1;
- resolve candidate;
- compile candidate;
- return impact/rejection information;
- create no config revision;
- create no event;
- update no payload;
- mutate no builder_config;
- consume no idempotency key as committed intent.

--------------------------------------------------
16.4 Idempotency
--------------------------------------------------

Update existing frontend senders so one idempotency key represents one user intent and survives
transport retry.

Do not generate a different key for every retry.

Where old clients omit the key:

- preserve backward compatibility safely;
- use a server/request mechanism that cannot duplicate the same accepted request during automatic
  retry;
- document the compatibility limit;
- do not weaken the canonical RPC’s idempotency contract.

--------------------------------------------------
16.5 Regression
--------------------------------------------------

Existing Command Panel design controls must:

- still visibly work;
- produce the same effective design;
- now create a revision and event;
- not write builder_config for canonical Verses;
- survive reload/re-entry;
- reject stale clients clearly;
- keep pinned legacy behavior unchanged.

==================================================
17. W-2 EXISTING CREATION CUTOVER
==================================================

The old Creator remains visually unchanged until Phase 10, but its underlying writer must become
canonical-safe now.

For recipe-identified Self-Verse creation:

1. Determine the stable Verse identity before canonical initialization.
2. Create/allocate the Verse using the existing repository-compatible integer identity.
3. Preserve recipe-instance source_builder_config snapshot where it remains provenance truth.
4. Translate the old Creator payload into canonical config.
5. Stamp relationshipContractKey=legacy_open.
6. Assign the reserved canonical layout identifier.
7. Resolve and compile.
8. Initialize Config Core revision 1 through the approved init path.
9. Associate/persist the compiled projection coherently.
10. Expose/activate the Verse only after canonical initialization and compile succeed.
11. Return the same owner-facing creation result expected today.

Do not continue writing verses.builder_config as the configuration authority for new eligible
Self-Verses.

If current creation cannot be one database transaction:

- use an explicit pending/inactive creation state;
- prevent routing, discovery, invite, or owner re-entry until completion;
- compensate/clean up safely on failure;
- leave no active partially initialized Verse;
- test forced failure at every boundary.

Full Creator v2 atomic birth UX remains Phase 10, but Phase 3 must eliminate active Verses born with
split or missing configuration authority.

New old-Creator Verses created after Phase 3 use legacy_open until Creator v2.

PINNED_LEGACY creation is not a valid new-creation outcome.

==================================================
18. W-3 RECIPE MIGRATION CUTOVER
==================================================

Rewrite migrateVerseRecipeHandler.

For canonical Verses:

- recipe identity changes use mutation_class='migration';
- require owner authorization;
- dry-run target translation/resolution/compile first;
- produce migration impact;
- preserve immutable history;
- update canonical identity and derived projection coherently;
- emit revision/event;
- do not write builder_config;
- reject stale revision;
- preserve current supported migration behavior.

For eligible legacy Verses encountered during rollout:

- canonicalize through the approved migration path before recipe mutation, or
- perform one coherent migration+initialization operation;
- do not leave them dual-writable.

For PINNED_LEGACY:

- reject with a machine-readable pinned_legacy_recovery_required reason;
- do not treat ordinary recipe migration as implicit identity recovery;
- future recovery requires its own approved flow.

For predefined:

- preserve existing separate behavior;
- do not route through Self-Verse Config Core.

==================================================
19. LIVE CANONICALIZATION PLAN
==================================================

After all shadow parity checks pass and cutover-compatible code is active, canonicalize eligible
production Self-Verses.

No second approval pause is required.

--------------------------------------------------
19.1 Cutover manifest
--------------------------------------------------

Create an aggregate-safe run manifest containing:

- run ID;
- migration/translator/resolver/parity versions;
- eligible count;
- per-recipe counts;
- per-Verse opaque identifier or internal ID excluded from public report;
- legacy source hash;
- config hash;
- effective hash;
- shadow parity status;
- cutover status;
- revision created;
- event created;
- projection revision/hash;
- fallback snapshot status;
- error/retry status.

Do not expose private content or owner identity.

--------------------------------------------------
19.2 Race protection
--------------------------------------------------

For each Verse:

- lock or otherwise guard the authoritative Verse source;
- verify builder_config still matches the shadow-tested legacy source hash;
- reject stale legacy source with a typed stale_legacy_source result;
- rerun shadow parity when source changed;
- do not initialize from an older snapshot;
- ensure W-1 cannot race a legacy write through the cutover boundary.

Add database-level expected-legacy-hash verification to initialization if required.

--------------------------------------------------
19.3 Per-Verse transaction
--------------------------------------------------

For each eligible Verse:

1. Confirm classification and recipe identity.
2. Confirm not predefined.
3. Confirm no canonical config exists.
4. Confirm current legacy source hash.
5. Confirm shadow parity PASS.
6. Resolve and compile again from the locked/current source.
7. Call atomic initialization.
8. Insert canonical config with:
   - configRevision=1;
   - configAuthority=canonical;
   - config_hash;
   - effective_hash;
   - legacy_open;
   - canonical layout identifier;
   - preserved Mode;
   - translated origin;
   - normalized design/overrides.
9. Insert revision 1:
   - mutation_class=migration;
   - parent_revision=NULL;
   - rollback/provenance impact;
   - translator/resolver/parity versions;
   - idempotency key.
10. Insert bounded internal config migration event.
11. Persist/stamp coherent compiled projection.
12. Commit.
13. Re-read through canonical provider.
14. Recompile/re-enter.
15. Re-run parity.
16. Verify builder_config is now write-protected.
17. Mark success.

If any step fails:

- the Verse remains legacy authority;
- no partial config/revision/event/projection persists;
- fix an in-scope systemic cause and retry;
- do not mark canonical manually;
- do not skip parity;
- do not guess data.

--------------------------------------------------
19.4 Rollout order
--------------------------------------------------

Use a canary progression:

1. one low-risk eligible Verse with complete parity;
2. one Channel Hub Verse;
3. one Reader Verse;
4. remaining Channel Hub and Reader Verses;
5. one Verse from each remaining recipe;
6. remaining eligible Verses.

After each group:

- verify row counts;
- verify revision/event counts;
- verify compiled parity;
- verify current owner controls;
- run drift scan;
- verify no builder_config write occurred;
- inspect errors;
- continue automatically when green.

A failed Verse does not corrupt or roll back already successful independent Verses.

However, final Phase 3 GREEN requires every eligible Verse to be canonical or a captain-approved
reclassification. Do not quietly turn an implementation failure into PINNED_LEGACY.

==================================================
20. BUILDER_CONFIG FREEZE AND DRIFT
==================================================

builder_config cannot be globally removed because PINNED_LEGACY still depends upon it.

Implement an authority-aware freeze:

- canonical Verse → direct builder_config write rejected;
- pinned/legacy Verse → explicitly allowed through legacy adapter;
- predefined → existing separate behavior preserved.

--------------------------------------------------
20.1 Database enforcement
--------------------------------------------------

Install a production trigger or equivalent database guard on verses.builder_config.

When a canonical config row exists:

- raw builder_config UPDATE is rejected;
- error is typed;
- other unrelated Verse updates remain allowed;
- approved Config Core projection updates are unaffected.

Model Supabase default privileges and D-022 for every helper.

--------------------------------------------------
20.2 Static enforcement
--------------------------------------------------

Add/stage a CI/static rule that:

- detects new direct builder_config writes;
- allows only explicitly documented legacy compatibility locations;
- identifies W-1/W-2/W-3 if they regress;
- does not falsely treat source_builder_config recipe snapshots as builder_config authority;
- does not ban read-only migration/audit scripts without classification.

Phase 3 report must list the remaining authorized legacy writer locations.

--------------------------------------------------
20.3 Drift baseline
--------------------------------------------------

Do not compare current canonical config to frozen builder_config after legitimate canonical owner
mutations; that would create permanent false alarms.

For migrated existing Verses:

- revision 1 after_config/config hash is the canonicalized legacy baseline;
- legacy source hash is recorded at cutover;
- translator version is recorded;
- drift job compares current legacy source against its preserved cutover baseline;
- later canonical revisions do not invalidate the baseline;
- unexpected raw legacy-source change alerts;
- intended canonical change does not alert.

Exclude or separately classify:

- PINNED_LEGACY;
- new canonical Verses with no legacy baseline;
- predefined Verses.

Run the drift job at least twice during this phase and prove idempotent results.

Schedule it using the real project job mechanism if one exists.

Do not invent a scheduler claim that is not operational.

==================================================
21. REALTIME INVALIDATION
==================================================

Implement privacy-safe Verse configuration invalidation.

After a Config Core transaction commits:

- broadcast only bounded invalidation metadata;
- clients treat the event as a stale-state signal;
- clients refetch authoritative scoped state;
- events are never authoritative configuration.

Allowed payload:

- eventType;
- subjectType;
- configRevision;
- optionally effectiveHash or a short non-sensitive freshness token if needed.

Never include:

- canonical config;
- before/after config;
- patches;
- participation details;
- private content;
- owner identity;
- member data;
- Resources;
- private Verse names/slugs.

--------------------------------------------------
21.1 Channel privacy
--------------------------------------------------

Inspect and use the real secure Realtime mechanism.

Verse-scoped channels must not become an unauthenticated enumeration surface.

Use:

- private authorized channels; or
- an existing authenticated Verse membership/ownership mechanism; or
- another repository-backed scoped invalidation mechanism that provides equivalent privacy.

Do not expose verse_events through broad client SELECT.

Do not grant clients access to revision before/after configuration merely to make Realtime work.

If Supabase private-channel authorization is unavailable in the current product, implement the
safest truthful owner-scoped invalidation path and report the limitation. Do not silently create
public Verse channels.

--------------------------------------------------
21.2 Client behavior
--------------------------------------------------

For the existing owner Command Panel/config surfaces:

- retain loaded configRevision;
- on a higher revision notification, refetch;
- ignore duplicate/lower revisions;
- handle reconnect by refetching current revision;
- handle stale mutation response explicitly;
- never merge event payload into local authority;
- avoid infinite refetch loops;
- preserve current launcher/provider behavior.

Member-facing notices are Phase 9 and must not be invented here.

==================================================
22. DURABLE EVENT POLLER
==================================================

Build one polling-worker foundation over verse_events.

Requirements:

- one worker process/service, not a new event-bus architecture;
- at-least-once processing;
- bounded batches;
- stable ordering by event ID;
- durable cursors;
- crash-safe replay;
- idempotent handler contract;
- no cursor advancement before successful processing;
- monotonic cursor advancement;
- safe concurrent-worker behavior;
- privacy-safe logs;
- bounded retry/backoff;
- poison-event handling that does not silently skip data.

--------------------------------------------------
22.1 Cursor writes
--------------------------------------------------

Phase 2 intentionally gave service_role SELECT-only table access.

Do not grant broad cursor-table DML.

Add a narrowly scoped SECURITY DEFINER cursor-advance RPC that:

- accepts consumer name and expected/current event position;
- advances monotonically;
- rejects regression;
- supports CAS/lease behavior if concurrent workers exist;
- grants service_role only;
- revokes all internal helpers per D-022;
- is tested against Supabase default privileges.

--------------------------------------------------
22.2 Logical consumers
--------------------------------------------------

event_consumer_cursors is keyed by consumer_name.

Do not use one global cursor that permanently consumes events for future unimplemented handlers.

Use separate logical consumer names or routing semantics so:

- Phase 3 invalidation/projection/drift handlers process their assigned events;
- future member notices can begin independently;
- future purge handlers can begin independently;
- future analytics/support consumers do not lose historical events unintentionally.

member.notice and purge.* event types may be declared but their product behavior remains later-phase
work.

Do not emit rights-change notices unless a real Phase 3 mutation requires and correctly classifies
them.

==================================================
23. FALLBACK AND ROLLOUT
==================================================

Implement recipe-aware and per-Verse rollout controls.

At minimum track:

- legacy compatibility provider enabled;
- canonical provider enabled;
- Config Core mutation route state;
- per-recipe canonicalization state;
- per-Verse authority;
- Realtime invalidation state;
- event poller state;
- drift job state;
- last-known-good projection.

Rules:

- flags have safe defaults;
- flag state is observable;
- fallback is tested;
- no flag permits dual writes;
- disabling a canonical runtime feature does not silently reactivate builder_config writes;
- legacy runtime lane remains through Phase 11 GREEN;
- PINNED_LEGACY remains independently supported.

Test:

- canonical runtime → last-known-good runtime projection;
- canonical authority remains canonical during ordinary runtime fallback;
- emergency authority fallback procedure;
- canonical re-entry;
- pinned legacy re-entry;
- predefined re-entry.

==================================================
24. PRODUCTION MIGRATIONS
==================================================

Create new Phase 3 delta migration files for production state changes.

Do not pretend Phase 3 functionality was part of the already-applied Phase 2 migrations.

Likely migration responsibilities include:

- effective_hash RPC evolution;
- exact-signature wrapper replacement;
- internal transaction-core evolution;
- compiled projection coherence support if database changes are required;
- expected legacy-source hash protection if required;
- canonical builder_config write guard;
- event cursor-advance RPC;
- Realtime publication/policy support only if safely required;
- indexes needed by drift/poller;
- new grants/revocations;
- PostgREST schema reload notification.

Migration requirements:

- idempotent;
- transactional;
- PostgreSQL 17.6 compatible;
- Supabase default privileges modeled;
- D-022 applied to every helper;
- lock and statement timeouts;
- no top-level backfill inside the schema migration unless explicitly designed as a resumable
  separate data operation;
- clean-install test;
- upgrade-from-live-Phase-2 test;
- checksum recorded;
- production preflight;
- production apply;
- production verify.

Production migration and live backfill are authorized in this same execution.

==================================================
25. COMPLETE TEST MATRIX
==================================================

A. Resolver

1. Same inputs → identical output.
2. Same output → identical effective_hash.
3. Meaningful effective change → different effective_hash.
4. config_hash remains distinct.
5. activeClamps deterministic.
6. availability reasons deterministic.
7. legacy_open does not clamp current behavior.
8. unsupported relationship key rejects explicitly.
9. L2/L3 are not falsely active.
10. no viewer-private data enters global effective output.

B. Translator

11. All seven recipes translate.
12. Every known legacy variant translates to accepted origin.
13. Unknown variant becomes explicit legacy provenance.
14. Mode preserved.
15. designProfile preserved.
16. behaviorOverrides preserved.
17. missing optional fields receive current compiler-equivalent defaults.
18. identity conflicts reject.
19. PINNED_LEGACY is not assigned a recipe.
20. translation is pure and versioned.

C. Effective-hash transaction

21. Init stores config_hash and effective_hash atomically.
22. Mutation updates both appropriately.
23. Rollback resolves and stores effective_hash.
24. Failed transaction changes neither.
25. replay does not duplicate or alter hashes.
26. fingerprint conflict detects changed effective intent.
27. effective_hash cannot be client-overridden.
28. effective_hash is never NULL for canonical rows.

D. Projection consistency

29. Candidate compile happens before commit.
30. config/revision/event/projection are coherent.
31. stale projection write rejects.
32. failed compile creates no config revision.
33. failed projection persistence creates no config revision.
34. last-known-good fallback serves correctly.
35. payload/config revision association is correct.

E. Shadow parity

36. Every eligible live Verse passes the frozen semantic list.
37. All seven recipes represented.
38. no private payload stored in committed fixtures.
39. rerun is deterministic.
40. changed legacy source invalidates old parity.
41. byte-only timestamp differences do not fail semantic parity.
42. real semantic difference does fail.

F. W-1

43. Canonical design PATCH creates one revision/event.
44. Canonical behaviorOverride PATCH is transactional.
45. canonical PATCH does not write builder_config.
46. dryRun creates zero writes.
47. stale revision rejects.
48. retry replays.
49. existing response compatibility preserved.
50. pinned legacy PATCH still works through legacy authority.
51. predefined behavior unchanged.

G. W-2

52. Stable Verse identity allocated first.
53. recipe instance and canonical config agree.
54. new eligible Verse receives legacy_open.
55. revision 1 created.
56. compiled projection coherent.
57. no raw canonical-authority builder_config writer remains.
58. failure before init exposes no active Verse.
59. failure during init leaves no active partial Verse.
60. failure during compile leaves no active partial Verse.
61. successful re-entry matches creation output.

H. W-3

62. Canonical recipe migration uses migration class.
63. dry-run target compile occurs.
64. no builder_config write.
65. stale revision rejects.
66. failure leaves original config/projection intact.
67. pinned legacy receives recovery-required rejection.
68. predefined remains separate.

I. Database writer guard

69. direct builder_config write to canonical Verse rejects.
70. unrelated Verse fields can update.
71. pinned legacy builder_config write remains allowed.
72. legacy rollout row remains allowed.
73. source_builder_config snapshot is unaffected.
74. old raw writer cannot bypass via service_role.

J. Live backfill

75. each eligible Verse receives exactly revision 1.
76. each receives config_hash/effective_hash.
77. each receives exactly the intended event set.
78. parity remains green after canonical read.
79. legacy source hash matches cutover baseline.
80. rerun replays/skips safely.
81. no pinned legacy row created.
82. no predefined row created.
83. failed Verse remains legacy without partial state.
84. final canonical count equals fresh eligible count.

K. Realtime

85. commit produces bounded invalidation.
86. rollback produces invalidation.
87. replay produces no duplicate authoritative mutation/event.
88. event contains no private content.
89. unauthorized viewer cannot subscribe to private Verse invalidation.
90. client higher revision triggers refetch.
91. duplicate/lower revision ignored.
92. reconnect refetches.
93. stale mutation response handled.

L. Poller/cursor

94. ordered batch processing.
95. handler failure prevents cursor advancement.
96. crash/restart replays.
97. duplicate delivery is safe.
98. cursor cannot regress.
99. concurrent cursor advancement is safe.
100. future event type is not silently lost.
101. service_role lacks direct cursor-table DML.
102. cursor RPC privilege matrix is correct.

M. Drift

103. unchanged baseline stays green.
104. canonical owner mutation does not create false legacy drift.
105. raw legacy-source mutation alerts.
106. translator-version mismatch is explicit.
107. pinned legacy excluded/classified.
108. new canonical Verse without legacy baseline classified.
109. repeat scan idempotent.

N. Fallback

110. runtime fallback does not change authority.
111. runtime fallback does not reactivate builder_config.
112. authority fallback procedure is explicit and audited.
113. canonical re-entry succeeds.
114. pinned legacy re-entry succeeds.
115. predefined re-entry unchanged.

O. Security

116. anon/authenticated cannot execute Config Core RPCs.
117. service_role can execute only intentional wrappers.
118. all helpers/internal core inaccessible directly.
119. client actor spoof rejected.
120. event payload Verse/revision spoof rejected.
121. canonical config history not client-readable.
122. Realtime payload privacy verified.
123. production Supabase default privileges reproduced in harness.

P. Existing regression

Run at minimum:

- Phase 2 offline Config Core suite;
- Phase 2 PostgreSQL proof;
- builderCatalogCompilerConsistency;
- builderCompilePreviewContract;
- recipeInstanceHelpers;
- builderSoftPresenceContract;
- syntax checks;
- current Command Panel tests;
- current Creator tests;
- current recipe migration tests;
- predefined Verse tests;
- Rora Main tests;
- sharing/re-entry tests;
- Resource Core regression tests;
- moderation regression tests;
- all relevant existing Playwright/browser tests.

Q. Production proof

124. Production migration verification has zero failures.
125. Production pre-backfill shadow parity all eligible PASS.
126. Production backfill result count correct.
127. Production config/revision/event counts correct.
128. Production privilege matrix correct.
129. Production writer guard correct through safe transaction/rollback proof.
130. Production drift scan green.
131. Production Realtime smoke privacy-safe.
132. Production poller cursor smoke idempotent.
133. No unexpected writes to pinned/predefined.
134. Current owner mutation smoke works through Config Core using an authorized safe test strategy.
135. Existing product health/re-entry remains green.

Do not present unrun tests as passed.

==================================================
26. LIVE EXECUTION GATES
==================================================

Gate A exits when:

- fresh truth is recorded;
- deployment/writer topology is understood;
- no old uncontrolled writer will race cutover.

Gate B exits when:

- resolver/translator/provider/RPC evolution is implemented;
- all offline tests pass.

Gate C exits when:

- clean-install and Phase-2-upgrade PostgreSQL suites pass;
- Supabase grants are reproduced;
- full shadow parity harness works locally/synthetically.

Gate D exits when:

- Phase 3 production migration is applied;
- production verification passes;
- read-only shadow parity passes for every eligible live Verse;
- no authority has changed yet.

Gate E exits when:

- W-1/W-2/W-3 are authority-aware;
- compatible code is active wherever writes occur;
- existing legacy behavior remains green.

Gate F exits when:

- every eligible Verse is canonicalized independently;
- pinned and predefined remain untouched;
- every post-cutover parity check passes.

Gate G exits when:

- compiler reads one logical configuration path;
- current controls work revisioned;
- Realtime refetch works;
- poller/cursors work;
- no dual writer exists.

Gate H exits when:

- drift scans are green;
- fallback is proven;
- production regression is green;
- final report is complete.

Continue through gates automatically.

==================================================
27. STOP CONDITIONS
==================================================

Stop only if:

- a live old writer cannot be disabled or made authority-aware before cutover;
- production identity/classification becomes ambiguous;
- a supposedly eligible Verse cannot achieve semantic parity without changing product behavior;
- canonicalization would require guessing missing identity;
- Config Core cannot keep config/effective hash/projection coherent;
- W-2 cannot prevent an active partially initialized Verse without a new architectural decision;
- recipe migration cannot avoid split authority;
- secure Verse-scoped invalidation is impossible with current infrastructure and no equivalent
  safe path exists;
- a migration becomes destructive;
- production drift conflicts with expected schema;
- unexpected existing Config Core data appears;
- Phase 2 security guarantees would be weakened;
- a real privacy or permission regression is found;
- an operation belongs to a later phase;
- continuing would create two sources of truth;
- data loss or prolonged downtime becomes plausible;
- a required architecture decision is absent.

Do not stop for routine live-migration permission.

For a stop:

- preserve safe completed work;
- do not force remaining cutovers;
- keep affected Verses legacy;
- record exact evidence;
- state which Verses/recipes are affected using aggregate-safe identifiers;
- describe options;
- recommend a path;
- return YELLOW or RED.

==================================================
28. REQUIRED PHASE REPORT
==================================================

Write:

docs/reports/self-verse-variant-layer/
phase-03-resolver-legacy-cutover-invalidation-report.md

doc_key:

variant_layer_phase_03_resolver_cutover_report

Required sections:

1. Executive summary.
2. Recommended verdict.
3. Context consumed.
4. Fresh repository/production truth.
5. Starting classification counts.
6. Working-tree baseline.
7. Decisions added or applied.
8. Exact files and migrations changed.
9. Production migration checksums.
10. Resolver v1 contract.
11. Translator contract/version.
12. L0/L1 enforcement proof.
13. Config/effective-hash proof.
14. RPC signature evolution.
15. Projection consistency design/proof.
16. Canonical provider/compiler bridge.
17. Frozen semantic parity contract.
18. Shadow parity results by recipe.
19. W-1 cutover proof.
20. W-2 cutover proof.
21. W-3 cutover proof.
22. Live canonicalization manifest summary.
23. Per-recipe and total cutover results.
24. Pinned legacy isolation.
25. Predefined isolation.
26. Database writer-guard proof.
27. Remaining authorized legacy writers.
28. Realtime privacy/invalidation proof.
29. Poller/cursor proof.
30. Drift baseline and job results.
31. Fallback proof.
32. Production environment/deployment state.
33. Exact tests and results.
34. Failed/skipped tests.
35. Deviations and bugs.
36. Security/privacy matrix.
37. Rollout/flag state.
38. Exit-criterion ledger.
39. Obligations passed to Phase 4A/4B.
40. Working-tree handoff.
41. Exact report path.

Do not place private configuration, owner identity, Verse names, slugs, or content in the report.

==================================================
29. PHASE 3 FINAL EXIT GATE
==================================================

Recommend GREEN only if:

- production migrations are applied and verified;
- Resolver v1 is deterministic;
- L0 and behavior-neutral L1 are active;
- config_hash and effective_hash remain distinct;
- effective_hash is populated atomically;
- translator is pure and versioned;
- all seven recipes pass translation/parity;
- every eligible live Self-Verse is canonical;
- every eligible row has revision 1 and correct event/projection state;
- the final canonical count equals fresh eligible truth;
- all nine PINNED_LEGACY Verses remain legacy and untouched;
- predefined Verses remain behaviorally untouched;
- W-1 routes canonical mutations through Config Core;
- W-2 creates eligible Verses canonically;
- W-3 cannot bypass Config Core;
- canonical builder_config writes are database-rejected;
- no Verse is dual-writable;
- compiler/runtime consumes one logical configuration path;
- no consumer merges canonical and legacy sources;
- current Command Panel controls still work;
- current old Creator still works;
- current recipe migration behavior remains safe;
- Realtime invalidation is privacy-safe and operational;
- clients detect stale configuration and refetch;
- poller/cursor is replay-safe;
- drift job is green without false positives;
- fallback is proven;
- Phase 2 security guarantees remain intact;
- required production/regression tests pass;
- no unresolved P0/P1 remains;
- Phase 4A and Phase 4B can begin without repairing Config Core or migration architecture.

Otherwise recommend YELLOW or RED with exact evidence.

The executor cannot issue the binding verdict.

Do not begin Phase 4A or Phase 4B.

Return the complete report to the product owner and implementation captain for audit.
