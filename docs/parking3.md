RORA VARIANT LAYER
PHASE 3B — AUTHORITY-AWARE DEPLOYMENT, LIVE CUTOVER, AND FINAL CERTIFICATION
EXECUTION BRIEF

Executor: Claude Code / Opus
Phase type: Phase 3 completion, production deployment, live authority cutover
Execution target: one continuous closure execution
Current Phase 3 verdict: YELLOW
Required final outcome: binding-ready GREEN recommendation

Binding architecture:
docs/blueprint.md

Binding decisions:
docs/variant-layer/DECISIONS.md
D-001 through D-022

Persistent context:
docs/variant-layer-docs/variantContext.md

Phase 3 report:
docs/reports/self-verse-variant-layer/
phase-03-resolver-legacy-cutover-invalidation-report.md

Required closure report:
docs/reports/self-verse-variant-layer/
phase-03-deployment-live-cutover-closure-report.md

Required closure doc_key:
variant_layer_phase_03_deployment_cutover_closure_report

Do not begin Phase 4A or Phase 4B.

==================================================
1. PURPOSE
==================================================

Complete the still-open portion of Phase 3.

Phase 3’s resolver, translator, provider, canonicalizer, schema, RPC evolution, builder_config guard,
poller, Realtime foundation, drift logic, and rollout controls have been built and tested.

Production currently has:

- Phase 3 schema installed;
- Config Core tables empty;
- 0 canonical Verses;
- 0 revisions;
- 0 Verse events;
- 0 cursor rows;
- builder_config guard installed but inert;
- all rollout flags off;
- legacy Railway backend still running;
- W-1/W-2/W-3 still using legacy implementation;
- 16 eligible Self-Verses shadow-ready;
- 9 PINNED_LEGACY Verses;
- 4 predefined Verses.

This closure must:

1. Record and implement the captain’s Phase 3 audit corrections.
2. Complete real W-1/W-2/W-3 integrations before deployment.
3. Prove current-served-payload parity, not only recompile parity.
4. Correct rollback effective-state handling.
5. Restrict builderSurface to a temporary compatibility envelope.
6. Wire the authority-aware provider into actual compiler/read paths.
7. Deploy the complete authority-aware backend to Railway with all activation flags off.
8. Verify the deployed version and legacy behavior.
9. Rerun live parity against production.
10. Enable authority-aware behavior progressively.
11. Canonicalize all eligible production Self-Verses in canary groups.
12. Activate and verify Realtime invalidation, client refetch, poller, cursor, and drift.
13. Prove fallback behavior.
14. Return a complete final Phase 3 report.

==================================================
2. EXPLICIT DEPLOYMENT AUTHORIZATION
==================================================

The product owner explicitly authorizes deployment of the Phase 3 authority-aware backend to the
production Railway service serving api.rorasocial.com.

Authorization includes:

- preparing a scoped deployment commit or artifact;
- pushing/deploying through the established Railway workflow;
- applying narrowly necessary Phase 3 production migrations;
- changing Phase 3 Railway environment flags progressively;
- restarting/redeploying the backend as required by flag changes;
- production health verification;
- live canonicalization of phase-eligible Self-Verses;
- phase-assigned revision/event/projection creation;
- activating the Phase 3 event poller and drift mechanism;
- using one product-owner-controlled or established internal test Verse for a bounded reversible
  configuration smoke test;
- creating one temporary private owner/test-account Verse for W-2 creation verification only when
  an established safe test account exists;
- archiving/removing that temporary Verse through normal supported lifecycle after proof;
- authentication prompts required by Railway deployment.

No second routine deployment approval is required.

If Railway requires interactive authentication:

- ask the product owner to complete the authentication step;
- do not request secrets in plaintext;
- do not print or record credentials/tokens;
- resume the same execution after authorization;
- do not treat this as a new implementation phase.

Authorization does not include:

- changing unrelated Railway services;
- modifying unrelated environment variables;
- deploying unrelated dirty work;
- mutating another user’s Verse for testing;
- changing public Verse content;
- deleting user data;
- guessing PINNED_LEGACY identity;
- migrating predefined Verses;
- destructive builder_config removal;
- Phase 4 work.

==================================================
3. SINGLE-EXECUTION RULE
==================================================

Complete this closure through internal gates:

Gate A — Reconcile audit decisions
Gate B — Complete source integrations
Gate C — Full predeployment proof
Gate D — Deploy flags-off backend
Gate E — Production shadow verification
Gate F — Progressive live canonicalization
Gate G — Activate invalidation/poller/drift
Gate H — Live journey and fallback certification
Gate I — Final report

Continue automatically between gates when green.

Do not stop merely because:

- Railway deployment requires an ordinary authenticated command;
- production migration must run;
- flags must be changed;
- a bounded compatibility fix is needed;
- a test discovers an ordinary implementation bug;
- a canary must be retried after an atomic rollback;
- one Verse’s legacy source changed and its shadow parity must be rerun.

Stop only for genuine safety, identity, parity, deployment-target, security, or architecture
conditions listed later.

==================================================
4. REQUIRED CONTEXT INGESTION
==================================================

Read in order:

1. docs/variant-layer-docs/variantContext.md
2. docs/blueprint.md
3. This Phase 3B brief.
4. docs/variant-layer/DECISIONS.md
5. Phase 0 Variant Layer recon.
6. Phase 0 Resource/Rora Support recon.
7. Phase 1 report and closure report.
8. Phase 2A, 2B, and 2C reports.
9. Original Phase 3 report in full.
10. Every Phase 2 and Phase 3 migration.
11. Every configCore module.
12. Every Phase 2 and Phase 3 test.
13. Current W-1/W-2/W-3 implementation.
14. Current compiler and builder-preview readers.
15. Current Command Panel patch senders.
16. Current Creator flow.
17. Current recipe-migration flow.
18. Current frontend configuration state/subscription providers.
19. Current server startup and worker lifecycle.
20. Current Railway deployment instructions/configuration.
21. Repository AGENTS.md.
22. Current branch, HEAD, git status, and complete diff.

Acknowledge:

- Phase 3 is YELLOW.
- The database foundation is live but empty.
- The Railway backend remains legacy.
- No eligible Verse is canonical yet.
- Deployment is authorized.
- Live backfill is authorized.
- This closure must not begin Phase 4.

==================================================
5. DECISION-LOG ADDITIONS
==================================================

Add D-023, D-024, and D-025 to:

docs/variant-layer/DECISIONS.md

Do not modify D-001 through D-022.

--------------------------------------------------
D-023 — builderSurface Is a Temporary Compatibility Envelope
--------------------------------------------------

The Phase 3 canonical configuration may preserve legacy builder_config under builderSurface only
as a temporary compatibility envelope required to maintain semantic parity before Recipe Shape
Contracts exist.

Rules:

1. builderSurface is inside the one canonical config document; the old verses.builder_config column
   is not merged with it after canonicalization.
2. builderSurface is not a public independently mutable API.
3. Clients may not address or patch arbitrary builderSurface paths directly.
4. Structured canonical identity, relationship, participation, Mode, design, origin, layout, and
   override fields remain the Variant-facing configuration contract.
5. A single controlled compatibility adapter projects approved structured changes into
   builderSurface where the current compiler still requires the legacy shape.
6. Structured fields and builderSurface may not be independently writable.
7. Identity conflicts reject rather than choosing one representation silently.
8. builderSurface may not override structured policy or identity.
9. The authority-aware provider reads one canonical document and performs one deterministic
   projection; it does not merge canonical configuration with verses.builder_config.
10. Recipe contract extraction progressively removes builderSurface dependencies:
    - Channel Hub during Phase 4A/5;
    - Reader during Phase 4B/5;
    - remaining recipes during their Phase 12x-i gates.
11. Any builderSurface field that remains after recipe extraction must be classified and justified.
12. builderSurface is a migration bridge, not the final Variant architecture.

--------------------------------------------------
D-024 — Rollback Re-resolves Under Current Rules
--------------------------------------------------

A rollback restores a historical canonical configuration, not a historical effective state.

Rules:

1. The target revision’s after_config is historical configuration truth.
2. The target revision’s after_effective_hash is historical evidence only.
3. Before committing a rollback, the current Resolver must run against the restored canonical
   configuration using current:
   - resolver version;
   - relationship rules;
   - recipe contract where active;
   - profile versions;
   - platform constraints;
   - clamps;
   - entitlements;
   - service availability.
4. The current compiler/projection adapter must produce a currently valid projection.
5. A fresh effective_hash must be computed and stored.
6. The new rollback revision records:
   - rollback_of;
   - target historical effective hash;
   - newly resolved effective hash;
   - current resolver version;
   - any new clamp or compatibility differences.
7. A rollback that is invalid under current rules rejects with an explicit reason and suggested
   supported alternative.
8. Historical effective hashes must never be reused as though they represent current runtime law.

This supersedes Phase 3 judgment P3-J3.

--------------------------------------------------
D-025 — Served-State Parity Is Required Before Cutover
--------------------------------------------------

Canonical migration parity must compare against the behavior users currently receive, not only
against a fresh legacy recompile.

Each eligible Verse requires two comparisons:

1. Translation parity:
   current compiler(builder_config) versus current compiler(canonical translation).

2. Served-state parity:
   current stored/served compiled_payload versus the proposed canonical compiled projection.

Differences are classified as:

- volatile-only;
- metadata/version-only with no runtime effect;
- safe compatible refresh;
- real semantic change;
- unknown.

A Verse may automatically cut over only when differences are:

- none;
- volatile-only;
- proven metadata-only;
- proven safe compatible refresh.

A real or unknown semantic difference requires:

- preservation through a compatibility adapter;
- or explicit captain-approved migration impact;
- otherwise the Verse remains legacy.

“storedStale=true” is not by itself permission to replace live runtime behavior.

==================================================
6. GATE A — FRESH DEPLOYMENT AND PRODUCTION TRUTH
==================================================

Before editing:

1. Record current branch, HEAD, status, and dirty files.
2. Identify every Phase 2/3 file required by the backend deployment.
3. Identify unrelated user changes that must not enter the deployment.
4. Confirm the exact Railway project/service/environment serving api.rorasocial.com.
5. Confirm current deployed commit/version.
6. Confirm deployment trigger:
   - git push;
   - Railway CLI;
   - connected repository;
   - another established workflow.
7. Confirm current production start command.
8. Confirm current runtime environment flags.
9. Confirm whether Railway runs one or multiple backend instances.
10. Confirm how scheduled/background work should run.
11. Confirm production frontend deployment topology.
12. Confirm current production database counts.
13. Confirm Phase 3 schema checksum and privilege state.
14. Confirm all Config Core tables are still empty.
15. Re-run fresh Self-Verse classification.
16. Re-run 16/16 translation shadow parity before making source changes.

Do not deploy until the exact service target is proven.

Do not include unrelated dirty documentation or code in the deployment artifact.

==================================================
7. GATE B — builderSurface RESTRICTION
==================================================

Implement D-023.

Requirements:

- reject direct client patches targeting builderSurface;
- expose only supported structured mutation paths;
- one projection adapter updates builderSurface deterministically;
- identity values cannot disagree;
- behaviorOverrides cannot exist as two independently writable values;
- designProfile cannot drift between structured and compatibility representation;
- Mode cannot drift;
- origin provenance cannot be overwritten through builderSurface;
- arbitrary unknown builderSurface mutation rejects;
- Config Core request fingerprint covers the resulting canonical config;
- revision touched_paths show structured canonical paths;
- impact information does not present builderSurface as an owner-facing control.

Tests:

- direct builderSurface patch rejects;
- structured design mutation updates compatibility projection exactly once;
- structured behavior mutation updates compatibility projection exactly once;
- identity conflict rejects;
- old builder_config column is never read for canonical mutation;
- canonical compile remains byte/semantically compatible;
- no merge path exists.

==================================================
8. GATE B — ROLLBACK CORRECTION
==================================================

Implement D-024 before deployment.

Change rollback orchestration so:

1. Service reads the target revision’s after_config.
2. L0 validates it under current schema.
3. Current L1/L2/L3 active layers run.
4. Resolver v1 or current resolver resolves it.
5. Current projection adapter compiles it.
6. Fresh effective_hash is computed.
7. Candidate projection is produced.
8. Config Core commits the forward rollback atomically.
9. New revision records historical and new effective hashes.
10. Realtime invalidation emits after commit.
11. Projection revision matches new config revision.

The database RPC must not silently substitute the target historical effective hash.

If an RPC signature or revision metadata change is needed:

- create a new Phase 3B delta migration;
- keep D-022 privilege isolation;
- update exact-signature grants;
- model Supabase default privileges;
- test clean install and Phase-3 upgrade;
- apply production migration during this execution.

Tests:

- unchanged constraints may produce the same effective hash;
- changed constraints produce a fresh different hash;
- historical hash retained as audit metadata;
- rollback-invalid-under-current-rules rejects;
- failure produces zero partial writes;
- replay remains idempotent;
- projection remains coherent.

==================================================
9. GATE B — SERVED-STATE PARITY
==================================================

Implement D-025.

For each eligible live Verse, compare:

A. Stored/served compiled_payload.
B. Fresh legacy compile.
C. Fresh canonical compile.

Use the frozen semantic field list from Phase 3.

Produce a three-way classification:

- stored versus fresh legacy;
- fresh legacy versus canonical;
- stored versus canonical.

For every difference record, aggregate-safely:

- path;
- category;
- current served value classification;
- candidate classification;
- runtime consumer;
- whether users could perceive it;
- compatibility action;
- final migration disposition.

Do not expose private payloads in reports.

If stored payload differences are only timestamps, hashes, catalog metadata, or unused fields, prove
that through current runtime readers.

If an actual route, surface, design token, block, permission flag, Resource declaration, Mode,
navigation input, or behavior differs:

- preserve the currently served behavior in the compatibility projection;
- or stop that Verse’s cutover;
- do not call it harmless merely because current catalog output changed.

Every Verse must reach served-state parity PASS before canonicalization.

==================================================
10. GATE B — W-1 REAL INTEGRATION
==================================================

Wire the authority-aware path into the actual:

updateVerseAdminConfig

Do not leave this as a routing helper only.

For a canonical Verse:

- perform owner authorization;
- load canonical config and revision;
- reject arbitrary builderSurface patching;
- map existing supported request fields to structured canonical paths;
- classify:
  - backed design change → instant;
  - behaviorOverrides → transactional;
  - identity change → migration;
  - unsupported → explicit rejection;
- run resolver;
- compile candidate;
- calculate fresh effective_hash;
- produce bounded impact;
- use one stable idempotency key per intent;
- call Config Core;
- update projection atomically;
- return backward-compatible response fields plus revision metadata;
- never write verses.builder_config.

dryRun:

- runs validation, resolution, compile, and impact;
- performs zero writes;
- consumes no committed idempotency intent;
- returns current response compatibility.

For legacy/PINNED_LEGACY:

- preserve explicit legacy path;
- do not initialize implicitly;
- do not merge sources.

Tests must exercise the actual service function, not only routeAdminPatch.

==================================================
11. GATE B — W-2 REAL INTEGRATION
==================================================

Wire the authority-aware path into the actual:

createVerseInstance

When authority-aware creation is enabled and valid recipe identity exists:

1. Allocate stable repository-native Verse identity first.
2. Create the Verse in a pending/non-visible state if full transactionality is unavailable.
3. Preserve recipe-instance source_builder_config as provenance.
4. Translate old Creator input.
5. Set legacy_open.
6. Resolve.
7. Compile.
8. Initialize Config Core revision 1.
9. Persist/stamp projection coherently.
10. Mark the Verse active/exposable only after successful initialization.
11. Return the existing expected Creator result.

Do not make verses.builder_config the authority for new eligible Verses.

On failure:

- no active discoverable Verse remains;
- no invitation/join route exposes it;
- no partial Config Core rows remain;
- safe compensation/cleanup executes;
- error is explicit.

When the flag is off:

- existing creation behavior remains unchanged.

No new creation may become PINNED_LEGACY merely because translation failed.

Tests must exercise the actual createVerseInstance integration.

==================================================
12. GATE B — W-3 REAL INTEGRATION
==================================================

Wire the authority-aware path into:

migrateVerseRecipeHandler

Canonical Verse:

- owner authorization;
- current revision/CAS;
- target recipe validation;
- dry-run translation/resolution/compile;
- migration impact;
- Config Core mutation_class=migration;
- fresh effective_hash;
- coherent projection;
- no builder_config write;
- revision/event;
- failure preserves original config/projection.

PINNED_LEGACY:

- return pinned_legacy_recovery_required;
- no implicit recovery.

Predefined:

- remain outside Self-Verse Config Core.

Eligible legacy during a partial rollout:

- canonicalize coherently before migration or use one proven combined operation;
- never dual-write.

Tests must exercise the actual service integration.

==================================================
13. GATE B — PROVIDER AND READER INTEGRATION
==================================================

Wire configProvider into the actual canonical read/compiler paths.

At minimum resolve the Phase 1/Phase 3 reader obligations:

- compiler input;
- builder preview;
- mutation safety;
- control overview reads used during current PATCH;
- diversity/recipe-selection config input where applicable;
- recipe-instance identity fallback behavior;
- Verse preview/list enrichment where config-shaped values are used;
- creation readback;
- recipe migration readback;
- content-delivery display fallback where appropriate.

Rules:

- canonical Verse reads canonical only;
- translated legacy uses the pure adapter;
- pinned legacy uses explicit compatibility;
- predefined uses existing separate path;
- no source merge;
- source_builder_config remains recipe-instance provenance;
- compiled_payload remains derived;
- deferred Command Panel v2 taxonomy work remains Phase 9, but current controls must use truthful
  canonical values for canonical Verses.

Add static tests proving canonical readers cannot fall through to builder_config.

==================================================
14. GATE B — REALTIME CLIENT REFRESH
==================================================

Complete the deployed owner-client invalidation loop.

Backend:

- emit bounded payload after commit;
- never fail a committed mutation because broadcast fails;
- HMAC/capability channel remains non-enumerable;
- provide the authorized owner client enough scoped information to subscribe;
- never expose the server HMAC secret;
- never expose canonical config in the event.

Client:

- retain loaded configRevision;
- subscribe through the authorized owner configuration context;
- higher revision → refetch authoritative endpoint;
- equal/lower revision → ignore;
- reconnect → refetch;
- stale mutation response → refetch and explain;
- no event payload merge;
- no infinite loop;
- unsubscribe on Verse/context change.

If production frontend deployment is required to make this live, deploying the narrowly scoped
Phase 3 client changes through the established production frontend workflow is authorized.

Do not deploy unrelated frontend changes.

If frontend deployment requires a separate interactive authentication step, request it safely and
continue the same execution.

==================================================
15. GATE B — POLLER, DRIFT, AND FALLBACK
==================================================

Poller:

- integrate with real server startup or approved worker lifecycle;
- prevent unsafe duplicate workers;
- use cursor CAS;
- separate logical consumers;
- handler failure prevents advancement;
- no future event class is silently consumed;
- bounded retries/backoff;
- privacy-safe logs.

Drift:

- integrate with a real scheduler or operational lifecycle;
- do not merely leave an uncalled module;
- use distributed/singleton protection where multiple Railway instances are possible;
- compare legacy baseline, not current canonical revisions;
- run after each cutover group;
- schedule ongoing execution;
- report last successful run and next expected run.

Fallback:

Implement and document two separate paths:

1. Runtime fallback:
   - serve last-known-good projection;
   - keep authority canonical;
   - keep builder_config frozen.

2. Emergency authority fallback:
   - operator-only;
   - mutations paused;
   - only automatically permitted when canonical revision is still revision 1 and legacy baseline
     remains exact;
   - reject automatic flipback after later canonical mutations unless reconciliation is supplied;
   - audit the transition;
   - preserve canonical history;
   - never silently discard changes.

Prove fallback in ephemeral/integration testing before live cutover.

A production authority flipback need not be performed on a real customer Verse merely for testing.

==================================================
16. GATE C — PREDEPLOYMENT TESTING
==================================================

Before Railway deployment, run:

- all Phase 2 suites;
- all original Phase 3 suites;
- new D-023 tests;
- new D-024 rollback tests;
- new D-025 three-way served-parity tests;
- actual W-1 integration tests;
- actual W-2 integration tests;
- actual W-3 integration tests;
- provider/reader integration tests;
- Realtime client tests;
- poller lifecycle tests;
- drift scheduling tests;
- fallback tests;
- clean PostgreSQL install;
- Phase-2-to-Phase-3-to-Phase-3B upgrade;
- Supabase default-privilege parity;
- syntax/lint/build;
- relevant Command Panel tests;
- Creator tests;
- recipe migration tests;
- sharing/re-entry tests;
- predefined tests;
- Rora Main tests;
- Resource Core tests;
- moderation tests;
- relevant Playwright/browser suites.

Required new proofs:

1. No canonical service function writes builder_config.
2. Actual W-1 integration creates one revision/event/projection.
3. Actual W-2 exposes no partial Verse.
4. Actual W-3 preserves original state on failure.
5. Rollback recomputes effective state.
6. All 16 served-state parity checks pass.
7. Every new helper follows D-022.
8. Flags off preserves legacy behavior.
9. Flags on routes correctly in an integration environment.
10. No source merge exists.

Do not deploy with failing required tests.

==================================================
17. GATE D — SCOPED DEPLOYMENT PREPARATION
==================================================

Prepare the deployable backend artifact.

Requirements:

- include every Phase 2 and Phase 3 runtime dependency;
- include package manifest changes required by runtime;
- do not include test-only embedded PostgreSQL in production runtime dependencies;
- include all authority-aware source integrations;
- include provider/compiler changes;
- include server startup/poller/drift integration;
- include Realtime emitter;
- exclude unrelated dirty work;
- preserve user documentation edits;
- record exact deployed commit SHA/artifact checksum;
- record previous deployed version for rollback;
- verify production start command;
- verify required environment-variable names without printing values.

Initial deployment environment:

- VARIANT_CONFIG_CORE_ROUTES_ENABLED=0
- VARIANT_ID_FIRST_ENABLED=0
- VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED=0
- VARIANT_CANONICAL_PROVIDER_ENABLED=0
- VARIANT_REALTIME_INVALIDATION_ENABLED=0
- VARIANT_EVENT_POLLER_ENABLED=0
- VARIANT_DRIFT_JOB_ENABLED=0

If a new Realtime HMAC secret is required:

- create/store it using Railway’s supported secret mechanism;
- never print or commit it;
- do not expose it to the frontend;
- verify backend access only.

==================================================
18. GATE D — RAILWAY DEPLOYMENT
==================================================

Deploy the authority-aware backend to the confirmed Railway production service with all Variant
activation flags off.

After deploy, verify:

- correct commit/version running;
- process healthy;
- health endpoint green;
- database connection healthy;
- Redis connection healthy where required;
- existing legacy routes healthy;
- current Command Panel legacy mutation still works through legacy path;
- current old Creator remains functional;
- current recipe migration remains functional;
- predefined Verses remain functional;
- no Config Core rows created;
- no events/revisions created;
- no unexpected logs;
- no builder_config guard errors;
- no startup worker runs while its flag is off.

If production frontend integration was required, deploy its scoped update with no subscription
activation until the corresponding backend flag is enabled.

==================================================
19. GATE E — POSTDEPLOY SHADOW PROOF
==================================================

With the new backend deployed but authority flags still off:

1. Reclassify live Verses.
2. Re-run three-way parity:
   - stored served payload;
   - fresh legacy compile;
   - fresh canonical compile.
3. Require every eligible Verse to PASS D-025.
4. Re-run translator parity.
5. Verify legacy owner mutations still work.
6. Verify no canonical rows exist.
7. Verify all four Config Core tables remain at expected counts.
8. Verify production privileges.
9. Verify writer guard remains inert for legacy rows.
10. Verify no new Verse was born during deployment into an ambiguous state.

If legitimate new eligible Verses appeared, include them in the cutover manifest after parity.

==================================================
20. GATE F — PROGRESSIVE FLAG ACTIVATION
==================================================

Enable authority-compatible code before canonicalization.

Recommended order:

1. VARIANT_CONFIG_CORE_ROUTES_ENABLED=1
2. VARIANT_CANONICAL_PROVIDER_ENABLED=1
3. VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED=1
4. VARIANT_ID_FIRST_ENABLED=1

After each change/redeploy:

- verify backend health;
- verify current legacy behavior;
- verify no canonical rows changed unexpectedly;
- verify no raw writer error;
- verify current owner routes;
- verify old Creator behavior;
- inspect logs.

With no canonical rows:

- W-1 should still route existing Verses legacy.
- W-2 should create new recipe-identified Verses canonically once ID-first is enabled.
- W-3 should remain safe and authority-aware.

Do not enable Realtime/poller/drift yet unless their startup behavior is independently safe with
zero events/config rows.

==================================================
21. W-2 LIVE CREATION PROOF
==================================================

Before backfilling all existing Verses, prove the deployed W-2 path.

Preferred target:

- established internal test account;
- or product-owner-controlled test account;
- private temporary Verse;
- no public content;
- no members invited.

Verify:

- stable Verse ID first;
- canonical config row revision 1;
- legacy_open;
- correct recipe identity;
- config_hash/effective_hash;
- coherent compiled projection;
- no authoritative builder_config write;
- successful owner re-entry;
- no partial visibility;
- failure compensation through controlled failure test where safely possible.

After proof:

- archive/remove the temporary Verse through supported lifecycle if safe;
- preserve required audit history according to normal system rules;
- exclude it from the 16-existing-Verse migration count;
- report it separately.

If no safe test account is available, use the least invasive product-owner-controlled path and
record the limitation. Never use another user’s Verse.

==================================================
22. GATE F — LIVE CANONICALIZATION
==================================================

Rerun shadow parity immediately before each group.

Use production canonicalizer and stale-source guard.

Canary order:

Group 1:
- one low-risk eligible owner-controlled Verse.

Group 2:
- one Channel Hub;
- one Reader.

Group 3:
- remaining Channel Hub and Reader Verses.

Group 4:
- one Verse from each remaining recipe.

Group 5:
- every remaining eligible Verse.

For every Verse:

1. Confirm eligible identity.
2. Confirm D-025 served-state parity.
3. Confirm expected builder_config under lock.
4. Resolve and compile.
5. Call atomic init.
6. Create revision 1.
7. Create bounded migration event.
8. Persist config_hash.
9. Persist fresh effective_hash.
10. Persist coherent projection and revision stamp.
11. Set canonical authority only on commit.
12. Re-read through deployed canonical provider.
13. Re-enter/runtime-check.
14. Confirm DB builder_config guard.
15. Run drift check.
16. Mark success.

After every group:

- count configs/revisions/events;
- verify projection revision;
- verify no NULL effective hashes;
- verify no builder_config changes;
- verify runtime health;
- verify Command Panel read;
- inspect Railway logs;
- run drift scan;
- rerun recipe parity;
- continue automatically when green.

Failure behavior:

- failed Verse stays legacy;
- no partial Config Core rows;
- fix systemic in-scope errors and retry;
- do not manually force authority;
- do not reclassify a known recipe Verse as pinned merely to finish.

Final target:

- every freshly eligible recipe-identified Self-Verse canonical;
- nine existing PINNED_LEGACY remain legacy unless fresh classification legitimately changed;
- predefined remain outside Config Core.

==================================================
23. W-1 LIVE MUTATION PROOF
==================================================

After the first canary becomes canonical, perform one bounded reversible owner-authorized design
mutation against a product-owner-controlled canary.

Authorization is granted for:

- a non-content design/config value;
- no permission reduction;
- no visibility change;
- no member impact;
- forward rollback after verification.

Verify:

1. Current revision loaded.
2. W-1 routes Config Core.
3. builder_config remains unchanged.
4. revision increments exactly once.
5. event emits exactly once.
6. projection revision increments coherently.
7. effective_hash is fresh.
8. Realtime invalidation emits when enabled.
9. client/refetch receives new revision.
10. reload/re-entry reflects change.
11. rollback uses current resolver.
12. rollback creates a new forward revision.
13. original visible design is restored.
14. builder_config remains frozen.

Do not mutate content, permissions, visibility, Resources, members, or recipe identity for this smoke.

==================================================
24. W-3 LIVE-SAFE PROOF
==================================================

Do not perform an unnecessary recipe migration on a real customer Verse.

Production proof may use:

- dryRun against a product-owner-controlled canonical canary;
- invalid target rejection;
- stale-revision rejection;
- pinned-legacy recovery-required rejection through a safe read/rejection path;
- ephemeral full success mutation.

Verify deployed W-3 calls the actual authority-aware handler and cannot write builder_config for
canonical Verses.

==================================================
25. GATE G — REALTIME, POLLER, AND DRIFT ACTIVATION
==================================================

After canonical canaries are stable, enable progressively:

1. VARIANT_REALTIME_INVALIDATION_ENABLED=1
2. VARIANT_EVENT_POLLER_ENABLED=1
3. VARIANT_DRIFT_JOB_ENABLED=1

Realtime:

- verify deployed backend emits;
- verify authorized owner client subscribes;
- verify higher revision refetches;
- verify duplicate/lower revision ignored;
- verify reconnect refetch;
- inspect payload for forbidden fields;
- verify unauthorized/random channel access cannot discover meaningful channels;
- record the temporary capability-channel limitation for Phase 8/9 hardening.

Poller:

- verify only intended logical consumer cursors exist;
- verify ordered drain;
- verify no duplicate side effects;
- verify restart/replay;
- verify poison handling;
- verify no future event class is consumed incorrectly;
- verify service_role still has no direct cursor DML.

Drift:

- verify real scheduler/lifecycle invocation;
- run immediately after cutover;
- run a second time to prove idempotence;
- verify all canonicalized legacy baselines clean;
- verify canonical owner mutation does not trigger false legacy drift;
- verify pinned/new/predefined classifications;
- record next scheduled execution.

==================================================
26. GATE H — FALLBACK CERTIFICATION
==================================================

Prove:

Runtime fallback:

- canonical authority remains canonical;
- last-known-good projection can serve;
- builder_config stays frozen;
- returning to canonical projection succeeds.

Emergency authority fallback:

- operator procedure exists;
- only revision-1/no-later-mutation auto-fallback qualifies;
- baseline equality checked;
- post-mutation Verse rejects automatic fallback;
- transition audited;
- canonical history preserved;
- no silent loss.

Do not perform destructive authority fallback on a real customer Verse solely for proof.

Use ephemeral or safe isolated canary proof.

==================================================
27. FINAL PRODUCTION CERTIFICATION
==================================================

At final verification, prove:

- deployed backend version correct;
- required flags intentionally enabled;
- every eligible existing Self-Verse canonical;
- any newly created eligible test/real Verse classified separately;
- no pinned legacy canonicalized;
- no predefined canonicalized;
- each canonical row has config_hash and effective_hash;
- each migrated existing row has revision 1 and migration provenance;
- subsequent canary mutation/rollback revisions correct;
- events correspond exactly;
- projections stamped correctly;
- W-1/W-2/W-3 authority-aware;
- canonical builder_config changes rejected;
- current owner controls work;
- old Creator works through canonical initialization;
- recipe migration cannot bypass Config Core;
- canonical provider serves one source;
- no consumer merges builder_config;
- Realtime refetch operational;
- poller operational;
- drift operational;
- fallback documented/proven;
- Railway health green;
- frontend health green if deployed;
- Phase 2 security intact;
- no private data leaked.

==================================================
28. REQUIRED TESTS
==================================================

Run all prior Phase 2 and Phase 3 tests plus the new closure suites.

At minimum:

- variantLayerConfigCoreOfflineContract.mjs
- variantLayerConfigCorePgProof.mjs
- variantLayerResolverTranslatorContract.mjs
- variantLayerShadowParityContract.mjs
- variantLayerPhase3PgProof.mjs
- variantLayerCanonicalizeVerseContract.mjs
- variantLayerPhase3OperationsContract.mjs
- variantLayerWriterCutoverContract.mjs
- builderCatalogCompilerConsistency.mjs
- builderCompilePreviewContract.mjs
- builderSoftPresenceContract.mjs
- recipeInstanceHelpers.mjs
- npm run check:syntax

Add/run:

- builderSurface compatibility contract;
- current-resolver rollback contract;
- three-way served-state parity contract;
- actual W-1 service integration contract;
- actual W-2 service integration contract;
- actual W-3 service integration contract;
- canonical provider reader integration;
- Realtime client refetch contract;
- poller startup/lifecycle contract;
- drift scheduling contract;
- fallback contract;
- Railway deployed-version/health checks;
- production canonicalization verifier;
- production authority/writer verifier.

Run relevant existing:

- Command Panel tests;
- Creator tests;
- recipe migration tests;
- predefined regression;
- Rora Main regression;
- sharing/re-entry;
- Resource Core;
- moderation;
- applicable frontend build/browser tests.

Report exact commands, counts, failures, retries, and skips.

==================================================
29. STOP CONDITIONS
==================================================

Stop only if:

- Railway target cannot be verified;
- deployment credentials cannot be safely authorized;
- scoped deployment cannot exclude unrelated risky changes;
- deployed code version cannot be confirmed;
- old backend writer remains active after deployment;
- served-state parity finds an unknown/real semantic difference that cannot be preserved;
- writer integration requires an unapproved architecture;
- canonical mutation cannot keep projection coherent;
- W-2 exposes partial active Verses;
- rollback cannot re-resolve under current rules;
- a migration becomes destructive;
- production Config Core contains unexpected data before cutover;
- a Verse’s identity becomes ambiguous;
- a real user privacy/security regression appears;
- Realtime implementation leaks private information;
- phase activation causes material product errors;
- data loss or prolonged downtime becomes plausible.

Do not stop for routine production/deployment permission already granted.

When stopped:

- disable activation flags;
- keep uncut Verses legacy;
- preserve already-safe canonical Verses only when verified;
- use runtime fallback as needed;
- do not force remaining cutover;
- record exact evidence and containment state.

==================================================
30. REQUIRED CLOSURE REPORT
==================================================

Write:

docs/reports/self-verse-variant-layer/
phase-03-deployment-live-cutover-closure-report.md

doc_key:

variant_layer_phase_03_deployment_cutover_closure_report

Required sections:

1. Executive summary.
2. Recommended verdict.
3. Context consumed.
4. D-023/D-024/D-025 recording proof.
5. Fresh deployment/production truth.
6. Working-tree baseline.
7. Exact files changed.
8. Exact migrations/checksums.
9. builderSurface restriction proof.
10. Rollback-current-resolution proof.
11. Three-way served-state parity results.
12. Difference classification for all eligible Verses.
13. Actual W-1 integration.
14. Actual W-2 integration.
15. Actual W-3 integration.
16. Provider/compiler reader integration.
17. Predeployment tests.
18. Railway deployment version/timestamp/result.
19. Flags-off postdeployment proof.
20. W-2 creation proof.
21. Live canonicalization manifest summary.
22. Per-group cutover results.
23. Final counts.
24. W-1 live mutation/rollback proof.
25. W-3 live-safe proof.
26. Pinned legacy isolation.
27. Predefined isolation.
28. Database writer-guard proof.
29. Realtime/client-refetch proof.
30. Poller/cursor operational proof.
31. Drift scheduler/two-run proof.
32. Fallback proof.
33. Security/privacy matrix.
34. Production health/regression.
35. Exact test commands/results.
36. Failed/skipped tests.
37. Deviations and bugs.
38. Final rollout/flag state.
39. Exit-criterion ledger.
40. Obligations passed to Phase 4A/4B.
41. Working-tree/deployment handoff.
42. Exact report path.

Do not expose:

- credentials;
- Railway tokens;
- private Verse IDs;
- owner identities;
- Verse names/slugs;
- private configs;
- content.

==================================================
31. FINAL PHASE 3 EXIT GATE
==================================================

Recommend GREEN only if:

- D-023/D-024/D-025 are recorded and implemented;
- actual W-1/W-2/W-3 integrations exist;
- all integrations are tested before deployment;
- authority-aware backend is deployed to the correct Railway service;
- deployed version is confirmed;
- three-way served-state parity passes for every eligible Verse;
- all real/unknown stored-payload differences are resolved safely;
- every eligible existing Self-Verse is canonical;
- final canonical count matches fresh eligible truth;
- all canonical rows have config_hash/effective_hash;
- revisions/events/projections are correct;
- PINNED_LEGACY remains legacy;
- predefined remains isolated;
- no dual writer exists;
- canonical builder_config writes reject;
- W-1 works through Config Core live;
- W-2 creates eligible Verses canonically;
- W-3 cannot bypass Config Core;
- rollback re-resolves under current rules;
- current Command Panel controls work;
- current Creator works;
- provider/compiler uses one source;
- Realtime owner refetch works;
- poller is running safely;
- drift is scheduled and proven twice;
- fallback is honest and proven;
- Phase 2 security remains intact;
- production and regression tests pass;
- no unresolved P0/P1 remains;
- Phase 4A/4B require no Phase 3 repair.

Otherwise recommend YELLOW or RED with exact evidence.

Do not begin Phase 4A or Phase 4B.

Return both Phase 3 reports to the implementation captain for the binding whole-phase verdict.