# Rora Variant Layer — Decision Log (DECISIONS.md)

**Status:** Authoritative decision log referenced by `docs/blueprint.md` §0.2.
**Format:** `D-nnn | date | decision | reason | supersedes`. Entries are recorded as
prose to preserve the exact wording of their source; the header fields are given per entry.
**Provenance:**
- **D-001 … D-014** are copied **verbatim** from the governing blueprint (`docs/blueprint.md`
  v3, 2026-07-11, §0.2 "Decision log (pre-seeded)"). They are reproduced here without
  reinterpretation or shortening. Where this file and the blueprint ever disagree, the
  blueprint governs and this file is corrected.
- **D-015 … D-017** are the captain-/owner-approved clarifications introduced by the Phase 1
  Closure Pass brief (`docs/parking3.md` §3), recorded here on 2026-07-12 as instructed.
- This file was created during the **Phase 1 closure pass** to resolve the Phase 0 gap
  (the decision log was referenced by §0.2 but never created). It changes only through
  versioned entries; drift without an entry is a RED condition (blueprint §0.1).

> **Directory note:** the blueprint and the Phase 1 closure brief both name this file
> `docs/variant-layer/DECISIONS.md`, so it is created at exactly that path. The persistent
> orientation packet (`variantContext.md`) currently lives under the sibling directory
> `docs/variant-layer-docs/`; that naming split is recorded in the closure report and is not
> a blocker.

---

## Pre-seeded entries (verbatim from blueprint §0.2 — dated 2026-07-11)

- **D-001** — Phase 4A/4B produce contracts + polish only; layout registry, adapter
  registration, and compiler disposition rejection live in Phase 6. (Resolves the 4A↔6
  dependency inversion.)

- **D-002** — All existing Verses backfill to relationship contract `legacy_open` (permissive
  superset; never selectable in Creator; migration away is one-way). New Verses created before
  Creator v2 also stamp `legacy_open`. (Resolves resolver's missing input.)

- **D-003** — Per-Verse single-writer rule: a Verse's `config_authority` is `legacy` or
  `canonical`, never both writable. Cutover of the existing admin-config PATCH happens in
  Phase 3; eager canonical backfill of all Verses closes Phase 3.

- **D-004** — Production release gate is **Phase 11**, not Phase 16. Pilots go live to real
  users on Phase 11 GREEN; Phases 12–16 run against a live product.

- **D-005** — The two known auth gaps (Channel Hub `markChannelRead` membership/read-policy;
  delete-pin ownership scoping) are fixed in Phase 4A.

- **D-006** — Phase 7 ships a minimal owner layout switcher (thin slice of the Phase 9 Layout
  section) so its exit criterion is owner-facing and honest.

- **D-007** — Each Phase 12 recipe subphase splits into gate **i (Variant-compatible)** and
  gate **ii (Variant-expressive)**. The per-recipe alternative layout is required-by-default
  and deferrable per recipe only by explicit decision-log entry.

- **D-008** — Phase 14 is an audit/certification pass. Resource-slot construction is owned by
  12x-i via each recipe's Shape Contract `resourceSlots`.

- **D-009** — Purge/visibility: implement minimal real purge in Phase 9 (discovery/search
  cache removal + share-preview invalidation) and expose the visibility control through it.
  Exposure-*increasing* transitions (private→public) require an explicit confirmation summary
  but are not purge-gated.

- **D-010** — Layout Profile registry is **code-first** (like the existing resource-pack
  registry: static definitions validated at module load, one certified version active per
  key). No DB admin surface for profiles in MVP. Certification status changes are code deploys
  recorded in the decision log.

- **D-011** — Idempotency: client-generated UUID per user intent; stored on the revision;
  unique per (verse, key); duplicate calls return the existing revision with `replayed=true`.

- **D-012** — Canonical config materialization is **eager** for all Verses at Phase 3 close,
  after parity verification. The `builder_config` translation shim survives only as backfill
  generator and drift checker until sunset.

- **D-013** — Disposition inheritance precedence and `baseProfileKey` cycle rules are as
  pinned in §4.4; role filtering may only hide/limit, never move.

- **D-014** — Config Core validation activates in layers: L0 schema (Phase 2) → L1
  resolver/relationship envelope (Phase 3) → L2 recipe contract (per recipe, as contracts
  freeze) → L3 capability enforcement (Phase 8). Phase exit criteria state active layers
  explicitly.

---

## Closure-pass clarifications (approved by product owner + implementation captain — 2026-07-12)

These entries were approved in the Phase 1 closure brief (`docs/parking3.md` §3). D-016
and D-017 must be carried into the Phase 2 and Phase 3 execution briefs.

### D-015 — Pinned Legacy Self-Verse Rule

*Date:* 2026-07-12 · *Supersedes:* clarifies the §22.1 / "all Verses canonical" wording;
strengthens the blueprint's rule that unknown identity must never be guessed.

The nine identity-less Self-Verses are intentionally classified as **PINNED_LEGACY**.

Rules:

- Do not infer or guess a recipe identity.
- Do not automatically canonicalize them in Phase 3.
- They remain `configAuthority='legacy'`.
- Their rollout state remains `pinned_legacy`.
- They remain on the protected legacy runtime lane.
- They do not receive a recipe-aware canonical config, Shape Contract, or Layout Profile
  until a valid recipe identity is explicitly established.
- Recovery requires a future explicit migration flow with preview, parity verification, and
  owner/captain authorization.
- They are not blockers to canonicalizing identified Self-Verses.
- Phase 3's canonicalization exit means: "Every eligible, recipe-identified Self-Verse is
  canonical; every PINNED_LEGACY Self-Verse remains safely isolated and accounted for."
- The legacy runtime lane and any data it still depends upon may not be physically removed
  while a pinned Verse requires it.
- The post-Phase-11 `builder_config` drop is evidence-gated, not unconditional.

This is a deliberate safety exception to the "all Verses canonical" wording. It preserves the
blueprint's stronger rule that unknown identity must never be guessed.

### D-016 — Complete builder_config Writer Cutover

*Date:* 2026-07-12 · *Supersedes:* corrects the blueprint's single-writer assumption (§9.3–9.4)
after Phase 1 discovered three active writer classes rather than one. Must be carried into the
Phase 2 and Phase 3 execution briefs.

Phase 1 discovered three active writer classes rather than the one assumed by the blueprint:

1. Owner/admin configuration PATCH.
2. Existing Verse creation.
3. Recipe migration.

Rules:

- Phase 2 builds the database/RPC foundation and ID-first creation plumbing.
- Phase 3 routes the existing admin-config PATCH through Config Core.
- Phase 3 must also ensure the existing creation path cannot create a canonical-authority
  Verse while continuing to write configuration only through `builder_config`.
- Existing pre-Creator-v2 Verse creation must initialize canonical configuration safely once
  the resolver and canonical translation path exist.
- Recipe migration must use the Config Core migration mutation class or be rejected for
  canonical-authority Verses until that path is implemented.
- No Verse may have legacy and canonical writers active simultaneously.
- Direct `builder_config` write prohibition cannot activate until all applicable writers are
  cut over or explicitly isolated to PINNED_LEGACY Verses.
- Phase 10 replaces the user-facing Creator experience but is not the first phase responsible
  for protecting the underlying creation writer.

### D-017 — Predefined Verse Isolation

*Date:* 2026-07-12 · *Supersedes:* pins the treatment of predefined Verses for the Variant
Layer MVP (consistent with §0.3.13 and the regression strategy).

Predefined Verses remain outside Config Core mutation authority for the Variant Layer MVP.

Rules:

- They remain **PREDEFINED_REGRESSION_ONLY**.
- Their behavior, configuration authority, compilation, routing, and runtime must not change.
- They remain mandatory regression surfaces throughout the program.
- Config Core may support a future read-only mirror or compatibility representation only
  through a separate explicit decision and semantic-parity proof.
- A read-only representation must not make predefined Verses Self-Verses or permit Variant
  mutations.
- No current phase should add predefined Verse configuration rows merely for completeness.

---

## Phase 2 clarifications (approved by product owner + implementation captain — 2026-07-12)

These entries were approved in the Phase 2 execution brief (`docs/parking3.md` §4) and recorded
here on 2026-07-12 **before** implementation, exactly as instructed. They do not modify
D-001 … D-017.

### D-018 — Stored Config Hash and Effective Hash Are Distinct

*Date:* 2026-07-12 · *Supersedes:* clarifies the blueprint §9.2 field `effective_hash NOT NULL`
and the generic `before_hash`/`after_hash` revision fields; separates stored owner intent from
resolved runtime state.

Config Core must not confuse the hash of stored canonical intent with the hash of resolved
runtime state.

Definitions:

- **`config_hash`** — SHA-256 over deterministic canonical JSON representing
  `verse_configs.config`. It proves the identity of stored owner intent.
- **`effective_hash`** — SHA-256 over deterministic canonical JSON produced by the Phase 3
  resolver. It represents configuration after contracts, profiles, clamps, availability, policy,
  entitlements, and platform constraints have been resolved.

Rules:

1. Phase 2 creates and maintains `config_hash`.
2. `effective_hash` is nullable or otherwise explicitly unavailable during Phase 2.
3. Phase 2 must never populate `effective_hash` with `config_hash` merely to satisfy a NOT NULL
   constraint.
4. Phase 3 populates `effective_hash` when Resolver v1 becomes real.
5. Revision hash fields must explicitly represent configuration hashes: `before_config_hash` and
   `after_config_hash`.
6. Any older blueprint field named generically `before_hash`, `after_hash` is interpreted through
   this decision as a config hash during mutation storage.
7. Resolver output and `effective_hash` must never become writable owner input.
8. Hash serialization must be deterministic and cross-runtime tested.

Expected Phase 2 table adjustment:

- `verse_configs.config_hash`: required.
- `verse_configs.effective_hash`: nullable until Phase 3.
- `verse_config_revisions.before_config_hash`: nullable only where no previous config exists.
- `verse_config_revisions.after_config_hash`: required.

### D-019 — RPC Truth, Idempotency Ordering, and Replay Integrity

*Date:* 2026-07-12 · *Supersedes:* refines the blueprint §11.2 RPC signature (removes
`p_before_config`, replaces `p_after_hash` with `p_after_config_hash`) and pins the mutation
transaction ordering so revision truth is database-sourced, not caller-supplied.

The mutation RPC must derive transactional truth from the database.

Rules:

1. Authorization occurs before mutation processing.
2. The RPC must never trust a caller-supplied `before_config` as revision truth.
3. It reads and locks the current `verse_configs` row itself.
4. It records `before_config` and `before_config_hash` from the locked database row.
5. Idempotency lookup occurs before stale-revision rejection.
6. A retry of a previously committed identical request returns: the original revision;
   `replayed=true`; no new config write; no new revision; no new events.
7. Each revision stores an idempotency fingerprint derived from the immutable semantic request.
8. Reuse of the same idempotency key with a different fingerprint, actor identity, or semantic
   intent returns a typed `idempotency_conflict` error.
9. A retry using the original expected revision must still replay successfully even though the
   Verse has since advanced.
10. After idempotency lookup, a new request performs the expected-revision CAS check.
11. The database-sourced before configuration is used for the revision record.
12. The after configuration, patch, touched paths, mutation class, side-effect class, rollback
    target, and event request must form one fingerprinted intent.
13. Events are inserted only for a newly committed mutation.
14. Event `verse_id` and `config_revision` are assigned by the transaction, not trusted from
    caller payloads.
15. The complete mutation remains one database transaction.

The RPC signature may be refined from the blueprint to remove `p_before_config` and replace
ambiguous `p_after_hash` with `p_after_config_hash`. The Phase 2 report documents the final exact
signature.

### D-018/D-019 implementation note — verse identity type (repository-truth deviation)

Recorded here for durability because Phase 3 keys off the same identity; **it is a repository-truth
adaptation, not a new architectural decision**, and remains subject to captain ratification (see the
Phase 2 report §Deviations). The blueprint (§9.2) and this brief describe `verse_configs.verse_id`
as `uuid PK REFERENCES verses`. Live repository truth is that **`verses` has no uuid at all**: its
PK is `id integer` and the universal verse-scoped foreign-key target is `verses.verse_id integer`
(UNIQUE). Keying Config Core by uuid would require inventing a brand-new verse-uuid identity — a
forbidden second source of truth (§0.3, blueprint). Config Core therefore keys by
`verse_id bigint` with a real `REFERENCES verses(verse_id)` foreign key, matching the newest
verse-scoped convention (`verse_owner_audit_events`, `self_verse_*`). Actor/updated-by ids are
`bigint` (users are `rora.id integer`); `recipe_instance_id` is `uuid`
(`verse_recipe_instances.id`). No architecture semantic changes; only column types adapt to the
live schema.

---

## Phase 2B closure additions (approved by product owner + implementation captain — 2026-07-12)

These entries were approved in the Phase 2B production-migration closure brief
(`docs/parking3.md` §4) and recorded here on 2026-07-12 as instructed. They do not modify
D-001 … D-019. D-020 ratifies the Phase 2 deviations DEV-1 and DEV-4; D-021 establishes the
standing production-migration authorization for the remaining Variant Layer program.

### D-020 — Canonical Verse Identity Type

*Date:* 2026-07-12 · *Supersedes:* ratifies Phase 2 deviation DEV-1 and ID-first adaptation
DEV-4; reconciles the blueprint §9.2 `verse_id uuid PK` wording with live repository truth.

Repository truth establishes:

- `verses.id` is an integer primary key;
- `verses.verse_id` is the unique Verse-scoped identity used by current Rora systems;
- Verse rows do not have a UUID identity;
- `verse_recipe_instances.id` is UUID, but it is recipe-instance identity, not Verse identity.

Config Core therefore:

- references the existing `verses.verse_id` identity;
- uses the repository-compatible integer/bigint database type;
- does not introduce a parallel Verse UUID;
- does not create a second source of Verse identity;
- interprets "ID-first" as stable Verse identity before configuration and compilation,
  not specifically client-generated UUID;
- uses the same existing Verse identity through creation, configuration, compilation,
  routing, Resources, and future Variant operations.

Any future universal Verse UUID would require a separate approved architecture and migration
program. It is not part of the Variant Layer MVP.

This ratifies Phase 2 deviation DEV-1 and ID-first adaptation DEV-4.

### D-021 — Standing Live-Migration Authorization

*Date:* 2026-07-12 · *Supersedes:* establishes standing authorization for phase-owned
production migrations and backfills for the remaining Variant Layer program.

For the remaining Variant Layer program, the product owner authorizes executors to apply
production database migrations and phase-assigned production backfills during the same execution
that implements them.

A separate second run or routine approval pause is not required when all of the following hold:

1. The migration or backfill is explicitly owned by the current approved phase.
2. It follows the governing blueprint and decision log.
3. It has been tested locally, ephemerally, or in a confirmed non-production environment first.
4. Production schema truth has been inspected before application.
5. The operation is backward-compatible or follows the phase's approved transition protocol.
6. Rollout, fallback, parity, and verification requirements are satisfied.
7. The executor records every production operation in the phase report.

This standing authorization includes:

- additive tables, columns, indexes, constraints, functions, triggers, and policies;
- in-scope grants and revocations;
- phase-assigned backfills;
- phase-assigned authority transitions;
- phase-assigned data translations;
- phase-assigned drift jobs and event foundations;
- production verification required by the phase.

The executor must still stop before applying work that introduces:

- destructive data deletion;
- an unplanned table or column drop;
- irreversible loss of legacy data;
- a backfill not assigned to the current phase;
- unexpected production schema drift;
- an unreviewed identity remapping;
- a new source of truth;
- prolonged or unsafe locking;
- material downtime not anticipated by the phase;
- security or privacy weakening;
- credential or ownership changes outside the phase;
- an architectural decision not already approved;
- scope belonging to a later phase.

A stop caused by one of these conditions is a safety requirement, not a routine permission
request.

---

## Phase 2C closure additions (approved by product owner + implementation captain — 2026-07-13)

This entry was approved in the Phase 2C internal helper privilege closure brief
(`docs/parking3.md` §3) and recorded here on 2026-07-13 as instructed. It does not modify
D-001 … D-021.

### D-022 — Config Core Internal Function Isolation

*Date:* 2026-07-13 · *Supersedes:* closes the remaining public Config Core helper-function execution
surface left by the Phase 2B production closure report.

Every Config Core function not intentionally defined as a backend API RPC must have execution
revoked from PUBLIC, anon, authenticated, and service_role.

Only the three approved SECURITY DEFINER wrappers may be executable by service_role:

- apply_verse_config_mutation
- apply_verse_config_rollback
- apply_verse_config_init

The private transaction core and all canonicalization, hashing, rate-backstop, escaping, and trigger
helpers remain executable only through their owning/internal execution context.

Pure behavior does not justify public API exposure. Internal helpers must not become unauthenticated
computation surfaces.

---

## Phase 3 Recovery & Finalization additions (approved by product owner + implementation captain — 2026-07-14)

These entries were approved in the Phase 3 Recovery & Finalization brief
(`docs/parking3.md` §4) and recorded here on 2026-07-14 as instructed. They do **not** modify
D-001 … D-022, except that **D-033 supersedes the fixed count of three wrappers in D-022** (D-022's
isolation principle remains binding).

### D-023 — Builder Surface Compatibility Boundary

*Date:* 2026-07-14

`builderSurface` is a temporary, internal, immutable compatibility envelope. It is not a public
configuration domain and cannot become a second source of authority. Required properties: structured
canonical fields are authoritative; owner/public requests cannot directly patch `builderSurface`;
arbitrary legacy builder keys are rejected; one deterministic adapter produces compiler-compatible
input; the adapter starts from the immutable envelope and forcibly overlays authoritative structured
values; populated compatibility values cannot override disagreeing structured values; instant and
transactional mutations cannot replace the envelope; only a dedicated validated migration may replace
it; current Command Panel controls map through an explicit allowlisted canonical command registry;
Phase 4 recipe contracts progressively extract remaining compatibility fields without changing this
authority direction. The `builderSurface` field name may remain temporarily to avoid data churn, but
its semantics follow this decision.

### D-024 — Rollback Under Current Rules

*Date:* 2026-07-14

Rollback selects historical configured **intent**, not historical effective output. A rollback must:
(1) load the selected historical canonical configuration; (2) validate it under current L0/L1 rules;
(3) resolve it using the current resolver and platform constraints; (4) compile a fresh validated
runtime projection using the real numeric Verse ID; (5) calculate a fresh effective hash; (6) commit a
new monotonic rollback revision with the fresh projection atomically; (7) retain the historical
effective hash only as audit metadata; (8) emit invalidation after commit. If historical intent is
invalid under current rules, rollback fails without committing.

### D-025 — Three-Way Served-State Parity

*Date:* 2026-07-14

Canonical migration and projection replacement must distinguish: **A** the currently stored/served
runtime projection; **B** a fresh validated projection from the legacy source; **C** a fresh validated
projection from the canonical source. Classification: `A=B=C` neutral & current; `A` differs while
`B=C` → translation coherent but served state will change; `B` differs from `C` → not neutral, mutation
must stop; any invalid A/B/C shape → explicitly invalid, never treated as a normal stale refresh.
Comparisons use the real numeric Verse ID, `previewMode=false`, and the validated compiler payload —
not the wrapper. Volatile exclusions must be explicit and minimal.

### D-026 — Runtime Projection Persistence Contract

*Date:* 2026-07-14

Only a validated runtime payload may be persisted to `verses.compiled_payload`. It must be the
validated compiler `.payload` (never `{valid,payload,warnings}`); carry the real numeric Verse ID
matching the row; have `previewMode=false`; carry the expected top-level manifest/runtime fields; pass
payload schema validation; be stamped atomically to the Config Core revision that produced it.
Canonical read paths must never serve an invalid wrapper or silently fall back to frozen
`builder_config`. An invalid canonical stored projection may be recomputed from canonical authority in
memory, raising an operational alert and refusing unsafe legacy fallback.

### D-027 — Historical Parity Evidence Exception

*Date:* 2026-07-14

The original pre-cutover stored projections were overwritten without retaining their payloads/hashes.
The executor must attempt safe recovery from an already-available pre-cutover backup/PITR source
(temporary isolated restore only when it cannot affect production, is already available, adds no
unapproved cost, is used only to extract aggregate-safe parity evidence, and is removed afterward). If
exact historical A cannot be recovered, Phase 3 may still close only after: the permanent gap is
recorded honestly; current `B=C` is proven across every recipe; repaired current `A=B=C` is proven; all
seven recipes pass runtime/API/UI regression; protected lanes remain untouched; owner/captain-approved
compensation is cited. The report must never claim original served-state neutrality was proven when it
was not.

### D-028 — ID-First, Fail-Closed Eligible Verse Birth

*Date:* 2026-07-14

Every new recipe-identified eligible Self-Verse must receive its stable numeric Verse ID before final
compilation and Config Core initialization. It must not become active or return HTTP 201 until:
numeric-ID compilation succeeds; the recipe instance exists; canonical config/revision/effective hash
exist; the validated projection is stamped; required birth resources/seeds complete; final
parity/invariants pass. A failure may leave a hidden provisioning/failed record for safe cleanup, but
may not return or expose an eligible legacy Verse. Non-recipe/pinned compatibility creation remains
explicitly separate.

### D-029 — Atomic Canonical Recipe Migration

*Date:* 2026-07-14

For a canonical Verse, canonical config identity, compiled projection, revision/event state, old
recipe-instance archival, and new recipe-instance activation must transition atomically (preferred:
one DB transaction/RPC under row locks). A failure at any point leaves the previous canonical
configuration and previous active recipe instance fully authoritative. Pinned legacy migration remains
a typed 409 requiring an explicit recovery migration. Predefined Verses remain isolated.

### D-030 — End-to-End Invalidation

*Date:* 2026-07-14

A canonical mutation is not operationally complete until the owner client can detect its cached
revision is stale and refetch. The protocol must: keep broadcasts bounded and content-free; use an
unguessable owner-scoped channel capability exposed only through authenticated owner-authorized access;
never expose the server HMAC secret; compare incoming revision with the client's retained revision;
refetch only for a higher revision or reconnect uncertainty; ignore stale/duplicate broadcasts;
unsubscribe on Verse/account change and unmount; remain correct under at-least-once delivery. If
invalidation is enabled without a securely configured secret, the capability path must fail closed — a
public fallback salt is not permitted in production.

### D-031 — Operational Worker Delivery Semantics

*Date:* 2026-07-14

The event poller is at-least-once. Duplicate broadcasts are permitted and must be harmless because
clients deduplicate by revision. Cursor monotonicity, poison-event halt, restart replay, and consumer
isolation remain mandatory. Phase 3 does not require exactly-once delivery or a distributed singleton
if duplicate work is proven safe. Drift and poller execution must nonetheless expose durable or
independently verifiable last-success evidence. Two distinct production drift executions are required
for closure.

### D-032 — Authority Fallback Is a State Transition, Not a Flag Flip

*Date:* 2026-07-14

Disabling authority-aware writers is not an authority fallback. A fallback must: pause affected
mutations; lock the Verse; verify protected-lane classification; verify current canonical state against
its recoverable baseline; refuse unresolved canonical edits that cannot be represented safely; produce
a valid runtime projection; transition exactly one authority lane; preserve all Config Core revision
history; append an audit event; avoid simultaneous builder/canonical writability; support a tested
return-to-canonical path. The fallback tool must provide plan, dry-run, explicit apply confirmation,
and post-transition verification. Production execution during Phase 3 certification is limited to an
isolated private test Verse; existing real user Verses receive plan-only proof.

### D-033 — Config Core Security-Definer Wrapper Registry

*Date:* 2026-07-14 · *Supersedes:* D-022's fixed count of three service-role wrappers (D-022's isolation
principle remains binding).

Every service-role-executable wrapper must be explicitly listed, narrowly scoped, search-path pinned,
and covered by a privilege test. PUBLIC, anon, and authenticated receive no direct execution. Private
core/helpers remain inaccessible to all API roles. The decision log and final report must list the
exact approved signatures, including the cursor wrapper and any new Phase 3 transactional wrappers. The
currently approved service-role-executable wrappers are: `apply_verse_config_mutation`,
`apply_verse_config_rollback`, `apply_verse_config_init`, `advance_event_consumer_cursor`, and
`apply_verse_config_recipe_migration`.

*Registry update (2026-07-15, Gate H):* the atomic W-3 recipe-migration wrapper
`apply_verse_config_recipe_migration(bigint,bigint,text,bigint,jsonb,jsonb,text,text,text[],jsonb,text,text,text,jsonb,jsonb,integer,jsonb)`
is the fifth approved service-role wrapper (migration `2026-07-15_variant_layer_phase3_gate_h_recipe_migration.sql`).
It delegates the config commit to the private core `variant_config_apply_core` and, in the SAME
transaction, archives the previous recipe instance + activates the target instance (D-029). It is
SECURITY DEFINER, search-path pinned, service_role-only (PUBLIC/anon/authenticated revoked), and the
private core stays inaccessible to service_role. Grants are proven in
`variantLayerGateHRecipeMigrationPgProof.mjs`. Applied to production at Gate O (not during Gate H
development).

*Registry update (2026-07-15, Gate L):* the two D-032 authority-transition wrappers are the sixth and
seventh approved service-role wrappers (migration
`2026-07-15_variant_layer_phase3_gate_l_authority_fallback.sql`):
`apply_verse_authority_fallback(bigint,bigint,bigint,jsonb,jsonb,integer,text,jsonb)` (canonical→legacy)
and `apply_verse_return_to_canonical(bigint,bigint,bigint,jsonb,integer,text,jsonb)` (legacy→canonical).
Both are SECURITY DEFINER, search-path pinned, service_role-only; the private core stays inaccessible to
service_role. Grants are proven in `variantLayerGateLAuthorityFallbackPgProof.mjs`. Applied at Gate O.

*Registry finalization (2026-07-15, Gate M/N):* the D-033 registry is now CLOSED at **seven**
service-role-executable wrappers, with these exact final identity signatures (all SECURITY DEFINER,
`SET search_path = pg_catalog, public`, service_role-only, PUBLIC/anon/authenticated revoked):

1. `apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text,text[],jsonb,text,text,text,bigint,jsonb,jsonb,integer,text,text)` — **20-arg** (w1-twin adds `p_relational_slug`,`p_relational_visibility`);
2. `apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,jsonb,text,text,text,text,jsonb,text,jsonb,jsonb,integer)` — **15-arg** (D-024 current-rule);
3. `apply_verse_config_init(bigint,text,bigint,jsonb,text,text,jsonb,text,text,jsonb,jsonb,jsonb,integer)` — 13-arg;
4. `apply_verse_config_recipe_migration(bigint,bigint,text,bigint,jsonb,jsonb,text,text,text[],jsonb,text,text,text,jsonb,jsonb,integer,jsonb)` — 17-arg;
5. `advance_event_consumer_cursor(text,bigint,bigint)` — 3-arg;
6. `apply_verse_authority_fallback(bigint,bigint,bigint,jsonb,jsonb,integer,text,jsonb)` — 8-arg;
7. `apply_verse_return_to_canonical(bigint,bigint,bigint,jsonb,integer,text,jsonb)` — 7-arg.

The private core `variant_config_apply_core(...,18-arg)` and every helper/trigger function
(`variant_config_escape_string`, `variant_config_canonical_json`, `variant_config_hash`,
`variant_config_rate_backstop_per_minute`, `variant_config_reject_mutation`,
`variant_config_guard_builder_config`) remain inaccessible to service_role and all API roles. Every
superseded signature is proven ABSENT after the combined chain — the 15-arg + 18-arg mutation, the
10-arg rollback, the 9-arg init, and the 15-arg core. The full seven-wrapper matrix, obsolete-overload
absence, private-core sealing (including that Supabase default grants cannot reopen it), search_path
pinning, RLS, append-only history, no-direct-service-role-DML, builder freeze, and protected-lane
isolation are proven end to end over the FULL combined migration chain in
`variantLayerGateMSecurityMatrixPgProof.mjs` (19/19). Read-only production introspection (2026-07-15,
`scripts/phase3MigrationStateIntrospect.mjs`) confirms production currently carries the pre-Gate-O
signatures (mutation 18-arg, rollback 10-arg, no recipe-migration/fallback/return wrappers), i.e. all
four pending migrations remain PENDING and apply together at Gate O.

### D-034 — Channel Hub Visual-Only Mutable Ledger v1 and Official Preset Family v1

*Date:* 2026-07-27 · *Phase:* Design Studio DS-RP closure · *Status:* owner-approved, not activated.

The owner approves the **29** declared Switchboard visual coordinates as the initial
`OWNER_APPROVED_MUTABLE` **v1** set, including `profileCardSurface` and `profileCardRadius`. The
approval is presentational only. It grants no mutability over structure, layout, responsive
recomposition, visibility, behaviour, permissions, privacy, membership, moderation, data projection,
profile content/fields/viewer scope/placement/dimensions/roles/editability, or renderer ownership —
all of which remain fixed by the Channel Hub recipe and are structurally refused by the contract's
`immutableInvariants` and per-surface `protectedSemanticKeys`.

The ten presets **Midnight, Foundry, Porcelain, Terrace, Signal, Vellum, Basalt, Ember Court,
Meridian, Kiosk** are accepted as the official Channel Hub preset family **v1** and are frozen at
version `1.0.0` under the DS-RP preset lifecycle. Cormorant Garamond is accepted as Midnight's
expressive channel-title face; `FONT_REGISTRY_GAP` is retained as non-blocking future polish.

Bounded **solid and gradient** background editing is approved as a Design Studio capability and is
implemented as DS-R1 value kind `paint` (`solid` | `linear_gradient` | `radial_gradient`), added
alongside — never replacing — the single-colour `color` kind used for text, icons, borders, and focus.

*Boundaries of this decision:*

1. "Official v1" means approved preset identities and definitions. It is **not** production
   activation: there is no live Apply path, Command entry, Creator entry, production route, or Config
   Core writer, and the containing contract remains synthetic, `draft`, test-only, and ineligible for
   canonical use or new Verse creation.
2. Approving mutable coordinates does **not** freeze the canonical Switchboard base. The owner may
   continue polishing base values until the real Channel Hub Shape Contract is frozen.
3. The real `chat_community.channel_hub` Shape Contract is **not** registered or frozen by this
   decision.
4. Nine hardcoded Switchboard presentation literals (three gradients, the crest radial gradient, the
   resting node background/border/elevation, node title typography, three text-role colours, the
   composer surface/radius, and the context surface) remain a documented prerequisite for live preset
   application. Tokenizing them is required before a live Apply path, not before DS-R3's fixture-only
   overlay design.

*Evidence:* `docs/reports/self-verse-variant-layer/design-studio/variant-layer-design-studio-ds-rp-channel-hub-ten-preset-report.md`
and `docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_visual_presets_v1.md`.

### D-035 — One Control Plane per Self-Verse: the Global Command Launcher

*Date:* 2026-07-29 · *Supersedes:* the R3A domain-mast clause in
`phase-04a-channel-hub-r3a-switchboard-presentation-report.md` §"Domain mast" that gave the
Switchboard its own `[data-sbw-command]` Command entry and `[data-sbw-exit]` Exit control.

Every self-verse — every archetype, recipe, presentation and variant — is governed by exactly one
Command Panel, reached through exactly one affordance: the global, shell-level, draggable
`SelfVerseCommandLauncher` mounted by `Verse.jsx` whenever `blockMode === "self_verse"`. Exit Verse is
a row inside that panel and nowhere else.

Consequences that are binding on every present and future recipe:

1. A recipe MUST NOT render its own generic "Command" entry or its own "Exit Verse" control. A recipe
   MAY deep-link a *contextual task cue* (owner first-run setup, "Add resource", "Manage resources")
   into a named section of the same panel via `OPEN_COMMAND_PANEL { initialSection }`.
2. `EXIT_VERSE` from any origin other than `CommandPanelBlock` opens the Command Panel instead of
   exiting. No recipe gets a private bypass; the `SwitchboardRuntime` exemption that existed in
   `verseNav.jsx` is removed.
3. Every `Verse.jsx` render branch that returns early — including the Switchboard presentation branch
   and the `ChannelHubPresentationUnavailable` branch — MUST mount the launcher. Self-verses seal the
   browser Back button, so a branch without the launcher is a branch with no exit.
4. A recipe whose chrome would collide with the launcher reserves space for it (the Switchboard's
   `.sbw-mast` end gutter) rather than re-creating the control.

*Evidence:* `switchboardViewModel.contract.mjs` (no scene supplies `commandControl`/`exitControl`),
`switchboard-r3a.spec.ts` (zero recipe-owned chrome at every breakpoint), `switchboard-r3b.spec.ts`
(the global launcher is the only Command entry and reaches `OPEN_COMMAND_PANEL` exactly once through
the real `Verse.jsx` branch).

### D-036 — Switchboard Context Island + Inline Node Stream (the live dock is retired)

*Date:* 2026-07-29 · *Supersedes:* the R7 secondary live-channel dock
(`phase-04a-channel-hub-r7-secondary-live-channel-dock-final-reconstruction-report.md`) in its
entirety, and the R3A clause placing the People / Material / Reference triggers in the stage
masthead.

Three bindings, all owner-directed:

1. **One titled context stack.** The People / Material / Refer triggers leave the stage masthead and
   become a *context island* in the domain mast: a bordered group headed by the name of the channel
   it governs, plus a fourth control that dismisses the open panel. The context pane becomes the
   *dock island* — rounded on every corner, inset by the shared `--sbw-island-inset` on *every* side
   (including the stage side, so the stage surface and its masthead rule stop short of the island
   instead of framing both as one container), right-aligned to exactly the island's edges at every
   breakpoint. From 1000px up the mast is a single row, identity and island side by side; below that
   the two stack. The mast always reserves a slot for the global Command puck — the identity band's
   end inset when stacked, the gap between identity and island when in a row — and
   `selfVerseCommandLauncher.css` anchors the puck into whichever slot is live, on the same 1000px
   boundary. A recipe reserving space for the launcher rather than re-creating it is D-035 §4; this
   entry only moves where that reserved space sits.
2. **Selecting a channel re-scopes the stack rather than closing it.** The title follows the
   selection and the open panel re-loads for the newly selected channel. Cross-scope safety is
   unchanged and is still the controller's: `bind()` clears every pane, and the re-open is issued by
   the controller's *owner* after that re-bind — never by the shell, whose effects run first and
   would therefore fire against the old scope.
3. **The live dock is gone; the wall carries live activity instead.** Every readable channel node
   renders its own bounded activity stream (the wall envelope's new `recent`: up to 3 safe,
   newest-last lines, each moderated exactly like `latest`, degrading to the same authorless
   tombstone — which therefore carries no avatar). A glance at the wall now shows every channel at
   once, which is strictly more than the dock showed for one, so the second surface and its per-node
   "Dock" control are removed. The stream is chrome-free and each line carries its sender's avatar
   mark and name: it is part of the card, not a widget parked inside it. Live status (presence, media,
   freshness) sits above it, framing the conversation it introduces. The node's
   unread marker becomes a real `MARK_READ` control on the card's leading corner, routed to the
   existing read-marker owner (`verseNav.markChannelRead`); the runtime's local acknowledgement only
   suppresses the marker until a wall page generated after the ack proves the server agrees.

The wall stays one aggregate read: `recent` reuses messages the read model already loads and the
moderation lookup it already issues, so the fixed eleven-query production shape is unchanged.

*Evidence:* `docs/reports/self-verse-variant-layer/phase-04a-channel-hub-r8-switchboard-context-island-and-inline-node-stream-report.md`,
`channelHubWallSummaryContracts.mjs` (stream bounds, ordering, tombstone degradation, fixed call
count), `switchboardContextMount.contract.mjs` (one trigger group, re-open ordering).

### D-037 — The Real Channel Hub Shape Contract: 14 Coordinates, Frozen and Registered

*Date:* 2026-08-01 · *Phase:* Design Studio DS-R5 closure · *Status:* owner-approved, frozen and
source-registered, **not** activated on any Verse.

The owner's final mutable-value decision replaces the DS-RP experimental ledger for the real
recipe. The real `chat_community.channel_hub` Shape Contract declares exactly **14** Verse-wide
presentation coordinates:

| class | coordinates |
|---|---|
| wide desktop (7) | outer Hub paint, Floor paint, channel-stage paint, channel-card paint, card-title family, card-title size, card-title colour |
| all layouts (6) | channel interface family, channel-title family, channel-title colour, shared context-island colour, Verse-title family, Verse-title colour |
| compact (1) | one shared solid for the compact outer shell **and** the compact channel bed |

Anything not in that table is fixed, inherited, member-owned, or out of scope.

**Bindings.**

1. **Responsive applicability is declarative.** Shape Contract schema **1.3.0** adds one optional
   normative region, `presentation.responsiveApplicability`, stating which coordinates apply to
   which presentation class, which preview frame belongs to which class, and the class-specific
   contrast pairs a single `accessibility.contrastAgainst` cannot express. A wide-desktop value can
   no longer be hidden in CSS while the contract claims it applies everywhere. The class boundary is
   the repository's own reviewed one — the shell's inline size at 1280px, already owned by
   `switchboard.responsive.css` so both canonical desktop captures stay byte-identical — expressed
   once, in CSS. 200% zoom halves the effective width and therefore adopts `compact` by that same
   single rule. `1.0.0`, `1.1.0` and `1.2.0` may not carry the region, so every prior canonical byte
   string and hash is unchanged.
2. **Gradients are exactly two opaque stops**, on the four wide background coordinates only. The
   compact background is solid-only, and a wide gradient is never sampled, averaged, or otherwise
   guessed into a compact colour.
3. **One value, two surfaces, twice.** The context-island colour is one canonical value projected to
   both the People/Material/Reference control island and the context pane; the compact background is
   one canonical value projected to both the outer shell and the channel bed. Neither pair can
   diverge.
4. **Message-body typography is immutable.** The interface family reaches labels, metadata,
   composer and supporting UI; a member's own words keep the recipe's canonical reading face, pinned
   explicitly rather than inherited (`messageBodyTypography.immutable`).
5. **Verse scope only.** No room, group, channel, entity or member-specific presentation override is
   authorized, so no recipe-specific dynamic target adapter exists.
6. **The DS-RP 29-property ledger (D-034) remains frozen proof history** and is superseded as
   production authority. Its synthetic contract, presets and hashes are untouched and still verify.
   The ten preset *concepts* are reconstructed as a distinct real family, `channelHub.preset.*`,
   which cannot collide with the frozen `switchboard.preset.*` keys.
7. **The profile member canvas stays subaccount appearance**, never Config Core presentation state.
   The profile surface is declared with zero Verse-wide mutable properties; precedence is recipe
   default → member override → local unsaved preview. `verse_resolved` exists in the appearance
   vocabulary but is never produced, so DS-R5 invents no fifteenth control.
8. **Derived chrome is accessibility only.** Because the owner approved light backgrounds
   (Porcelain, Terrace, Vellum) while text tiers, hairlines, panel/elevated/sunken and the accent
   stay recipe-fixed, the recipe derives those from an approved background by one reviewed rule —
   and only when that background is actually overridden. The rule changes no radius, border width,
   shadow geometry, spacing, layout, motion or message typography, and the Verse's own accent is
   overridden only when it would otherwise be unreadable.

*Contract:* `chat_community` / `channel_hub` / `1`, schema `1.3.0`, capability `1.1.0`, status
`frozen`, `testOnly: false`, hash
`sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c`, registered once in
`PRODUCTION_SHAPE_CONTRACT_REGISTRY`.

*Closure amendment — 2026-08-01.* The DS-R5 in-place closure corrected four bounded
contract/evidence inconsistencies and **resealed** this contract. The provisional digest
`sha256:1c9854ec…dd623` is **superseded**; it was never committed, deployed, or stamped on any
recipe instance, so nothing external depended on it. The 14 mutable coordinates, their controls,
bounds, scopes and responsive applicability are **unchanged**; schema stays `1.3.0`. What changed:

- the runtime projection is now **complete for a bound instance** rather than delta-only, so the
  frozen contract base is realized instead of assumed, and "bound and clean" is structurally
  distinguishable from "unbound" (which still projects nothing and renders untouched);
- **A-01 reaches every classified channel-interface role**, message author names included, while the
  member-authored message body, the A-02 / A-05 / W-05 title coordinates and the profile renderer
  stay outside it;
- the **profile payload compatibility descriptor** was completed from three abbreviated field keys to
  the full 18-field viewer-safe surface (7 required + 11 optional) in the serializer's own shipped
  paths — the byte change that forced the reseal. Relationship / editable-field / action descriptors
  remain server-derived and are refused by the safe profile vocabulary;
- the fixed compact Floor/card beds and the channel masthead band are now **derived** from an
  approved background by the same reviewed rule as point 8 above, so a light preset can no longer
  render dark cards beneath the light-polarity ink it derives;
- that same rule was extended to close 19+ real axe contrast violations the analytic coordinate
  matrix could not see: the derived `panel`/`elevated`/`sunken` tiers are themselves beds, the five
  fixed semantic status hues are derived (against their own washes), and the accent is held to the
  4.5:1 **text** floor because this recipe uses it as text. Nothing is emitted at base or when
  unbound, so no dark theme and no unbound Verse moves.

*Boundary of this decision:* registration is **source** authority. No recipe instance gains
`runtime_flags.designStudio`, so every current Channel Hub Verse stays unbound, receives no Design
Studio command, and renders exactly as before. Activation, the profile mutation migration, and
deployment are separately reviewed release steps.

*Evidence:* `docs/reports/self-verse-variant-layer/design-studio/ds-r5-channel-hub-real-shape-contract-freeze-report.md`,
`docs/self-verse-design/chat-community/recipes/channel_hub/design/channel_hub_shape_contract_v1.md`,
`designStudioR5ChannelHubContract.mjs` (38), `designStudioR5RuntimeProjection.mjs` (28),
`designStudioR5Ingestion.mjs` (23), `designStudioR5Closure.mjs` (26),
`ds-r5-channel-hub-contract.spec.ts` (47), `ds-r5-closure.spec.ts` (66).

---

### D-038 — Creative Freedom Inside Declared Visual Coordinates, and the Channel Hub v2 Successor

*Date:* 2026-08-03 · *Phase:* Design Studio creative-freedom / legibility / guidance correction ·
*Status:* contract-neutral corrections implemented; successor **authored, certified and
source-registered**, **not** bound to any Verse.

The Design Studio was refusing designs it had no reason to refuse, and explaining the refusals it
was right to make in language no owner could act on. The owner's screenshot — a `#6B7280` Verse
title reported as *two* failures with the text *"the minimum guaranteed contrast across the
complete paint is below the contract floor"* — turned out to be exactly two defects, one in the
contract and one in the presentation of a correct verdict.

**The authoring policy, stated once.**

```
syntactically invalid / unsafe / unknown coordinate  -> reject
not authorized / stale binding / incompatible target -> reject
structural or product-logic mutation                 -> impossible
actual legibility relationship below threshold       -> preview allowed, Apply blocked
functional semantic role becomes indistinguishable   -> preview allowed, Apply blocked
valid visual value inside a declared kind            -> allow
curated swatch / preset membership                   -> never required
personal taste                                       -> never validated
```

**Bindings.**

1. **The two pictured failures were one conflict, counted twice.** `verseTitleColor` declares a
   property-level relationship against `verse_shell.hubBackground` **and** a compact class pair
   against `verse_shell.compactBackground`. Both are real, both were judged, and at the contract
   base both beds are `#0C0C0D` — so the owner saw two identical, unactionable messages for one
   colour they typed once. The resolver still emits one diagnostic per declared relationship; the
   owner-facing count is now grouped by the coordinate they would actually **edit**, with every
   failing bed named. One problem, two surfaces, one edit.
2. **A diagnostic now carries public-safe semantics.** `createPresentationDiagnostic` accepts a
   whitelisted `detail` — relationship role, required ratio, measured ratio (or a stated
   whole-field lower bound), background coordinate, background kind, presentation class, and a
   fail-closed reason. Field-by-field whitelisted: no path, hash, actor, payload, stack or module
   can travel. Stable codes are unchanged and remain the contract for tests and support.
3. **The Verse title is large text, and was held to the body-text floor.** `.sbw-mast-name` renders
   at `--sbw-domain-size`, whose smallest value in any shipped band is the phone floor of **24px**
   at weight **500** — WCAG 2.2 large-scale text at every applicable viewport, not just on desktop.
   Its correct floor is **3:1**, and `#6B7280` measures **4.04:1**. This is a normative threshold
   change and therefore a **successor**, not an edit. It moves exactly one coordinate:
   `stage.channelTitleColor` (18px/600) and `channel_node.cardTitleColor` (13–17px) are normal text
   and keep 4.5:1. The classification is guarded by a test that reads the real stylesheets and fails
   if any band's floor ever drops below 24px.
4. **Font enums are normative, so widening them is a successor too.** v2 adds three faces already
   loaded by the entry document — `spaceMono`, `deliusSwashCaps`, `pacifico` — and splits the
   display vocabulary so the expressive faces reach **only** `verseTitleFontFamily`, the one role
   this recipe renders at display size. Nothing is dropped, so every existing preset and override
   stays expressible. No new network request, no new licence, no runtime font URL, no upload.
5. **Functional distinction is enforced where an owner can actually break it.** Every semantic
   signal in this recipe is recipe-derived and already held above its floor by the reviewed chrome
   ladder — except the unread mark, whose fill was a fixed `#E0616E` literal painted directly on an
   owner-chosen card bed. A near-identical red card made it vanish; any light bed pushed it toward
   the floor. It is now derived **two-sidedly** in the token projection: the FILL to the reviewed
   **3:1** non-text floor against the card and Floor, and the INK to **4.5:1** against whatever fill
   that produced. Emitted only when it moves, so the accepted pill is byte-identical at base and on
   eight of ten presets. Shape, border, halo ring and count are untouched: state is never colour
   alone. **Same-hue is never banned — indistinguishable is.** This is a renderer correction and
   changes **no** contract byte.
6. **Curated values are shortcuts, never limits.** Exact `#RRGGBB` entry already existed and is
   preserved, certified and re-labelled as such; no second colour system, picker or model was added.
   Invalid input stays visible in the field rather than being silently discarded.
7. **Repairs are offered, never performed.** Deterministic, gamut-bounded, verified against the same
   authority that refused the value, and applied only by explicit choice — as an ordinary, undoable
   set operation on the property that failed. No second property is ever changed because the first
   one failed.

*Contracts:* v1 `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c` is
**byte-identical and unchanged**, and remains registered as a valid historical identity. The
successor is `chat_community` / `channel_hub` / `1`, schema `1.3.0`, capability `1.1.0`, status
`frozen`, hash `sha256:a6862aa5cf1f0f684f1bd6b70e288190a4421bbe9c487b2e4445d44e44a56ac1`. Both are
registered in `PRODUCTION_SHAPE_CONTRACT_REGISTRY`, which is keyed by the complete binding including
the digest, so the two identities can never be confused for one another.

*Boundary of this decision:* registration is **source** authority and stamps nothing. No recipe
instance gains or changes `runtime_flags.designStudio`; `resolveForRecipeInstance` returns null for
every unbound instance. **Verse 151 was not bound, rotated, sealed or mutated.** Which digest a
Verse should carry is a separate operator decision with its own handoff.

*Evidence:* `docs/reports/self-verse-variant-layer/design-studio/global-design-studio-creative-freedom-report-2026-08-03.md`,
`designStudioCreativeFreedom.mjs` (45), `ds-creative-freedom.spec.ts`, and the unchanged
DS-R1/R2/RP/R3/R4/R5 and L-001/L-002/L-003 suites.

---

### D-039 — The Reader's Two Identities, Its Curator Content Owner, and the Real Reader Shape Contract

*Date:* 2026-08-06 · *Brief:* `docs/parking3.md` (Reader final polish, mutable ledger, Studio
integration, contract freeze) · *Report:*
`docs/reports/self-verse-variant-layer/reader/reader-final-polish-studio-contract-freeze-report.md`

**1. A Reader now carries TWO identities, with two different durable owners.** The *official Verse
name* is canonical Verse identity, renders in the Reader's top mast, and belongs to the
Command/Verse identity path — the Reader's "Edit archive identity" flow may not touch it. The
*archive display name* is Reader archive content, renders in the body masthead, is edited through
that flow, and may differ from the Verse name. It lives beside the archive description on the same
canonical config owner under a new allowlisted owner-command key `reader.displayName`
(`mutationCommandRegistry.js`, the same class as the existing `showcase` recipe content key), so no
second title store was introduced. Unset falls back to the Verse name, so every archive that
predates the split renders exactly the heading it had.

**2. The archive display name can never outgrow the Verse title, structurally.** Both sizes derive
from ONE responsive ramp (`--rd-verse-title-size`); the display name is a bounded RATIO of it,
capped at `1` by the contract's own value schema. At the ceiling they are equal and no viewport can
invert the hierarchy — this replaces a second clamp that would have had to be kept in agreement by
hand.

**3. Curator bio and links are subaccount PROFILE CONTENT, on the existing canonical writer.**
They live in the Verse-scoped `verse_sub_accounts.profiledata` document that the Reader curator
projection already reads, and are written through the existing generic
`verseModel.updateProfileDataForSubAccId`, which deep-merges, scopes the UPDATE by both `verse_id`
and `user_id`, and runs the established profile moderation hook over bio text and link
labels/URLs. Authority is the Reader's own exact-owner boundary; URLs are sanitized to absolute
http/https by the existing `normalizeChannelHubAccountUrl` on write AND on read.
**NO_NEW_SCHEMA_MIGRATION** — no table, column, RPC, identity model or migration. The
Channel-Hub-gated `/channel-hub/profile/me` writer and the retired `/accounts/me` path were both
examined and are unusable by a Reader; neither was widened.

**4. Eleven owner coordinates, reconciled from post-polish source.** Reader background · general
Reader font · mast background · official Verse-title colour · archive display-name font / colour /
size · topic-rail background · curator-card paint (solid or two-stop linear only) · curator
display-name font · work-title font. Deliberately NOT coordinates, and derived instead: the text
ladder and hairlines, the curator card's stats bed, button beds, borders, avatar bed and ink, and
every topic-rail chip role. The deep recon's provisional 13-coordinate ledger is superseded.

**5. The real Reader Shape Contract is frozen and registered.** `editorial_journal` / `reader` /
`1`, schema `1.3.0`, capability `1.1.0`, status `frozen`, hash
`sha256:f2247ed40010bdde540b20ea1904167a672c802b67dfa4ee00533989cd244ed9`. Seven surfaces, eleven
Verse-scope coordinates, one presentation class (every coordinate applies at every certified
frame), six official v1 presets, and a `profileSurface` whose `mutablePropertyKeys` is **empty** —
the normative statement that no curator biography or link can ever become presentation state.

**6. The legacy Reader design surface is retired per-instance, never per-recipe.** Seven of the
eight `allowedDesignControls` were already no-ops (only `accent` reached the surface). The legacy
sheet is withdrawn exactly when an instance is BOUND, by the same rule Channel Hub uses, now
generalized to a per-recipe binding registry. An unbound archive keeps the legacy route and its
working `accent`; two design surfaces are never offered at once, and none is removed before its
replacement exists.

*Boundary of this decision:* registration is **source** authority and stamps nothing. No Reader
recipe instance gains `runtime_flags.designStudio`; `resolveForRecipeInstance` returns null for
every unbound instance. **Verses 183, 189 and 190 were not bound, stamped, sealed or mutated**, no
production SQL was applied, and nothing was committed, pushed or deployed. Binding and deployment
remain explicit owner operations.

*Evidence:* `readerShapeContract.mjs` (60), the Reader browser floor (140 across four suites,
including the new `reader-final-polish.spec.ts` at 58 with zero axe violations of any severity
across six surfaces), the unchanged DS-R1…R5 / L-001…L-003 / creative-freedom suites, and the
Channel Hub v1 and v2 hashes proven byte-identical after the Reader joined the registry.

---

### D-040 — Reader Discussion as One Successor Visual Coordinate

*Date:* 2026-08-06 · *Brief:* `docs/parking3.md` (Reader modifier) · *Status:* successor
**authored, sealed, source-registered and previewed**; **not bound** to any Verse.

The Reader modifier adds profiles, saves, ephemeral work presence, owner notes, optional
publication-fixed discussion and long-form reading behavior. Those are recipe semantics owned by
their existing runtime authorities; they do not widen Design Studio. The only new visual choice is
the discussion surface bed, recorded as the single Verse-scoped solid-colour coordinate
`discussion.discussionBackground`. Discussion availability, comment content, moderation,
membership permissions, nesting/pagination, saves and presence are protected semantic keys and
cannot enter presentation state.

The original Reader contract remains byte-identical at
`sha256:f2247ed40010bdde540b20ea1904167a672c802b67dfa4ee00533989cd244ed9` and remains registered for
exact historical resolution. Its successor keeps `editorial_journal` / `reader` / `1`, schema
`1.3.0`, capability `1.1.0`, and frozen status, and seals to
`sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25`. It has eight surfaces and
exactly twelve coordinates. The same six presets each account for all twelve coordinates exactly
once; the discussion bed is represented in its own surface preview and in the whole-composition
preview with deterministic synthetic comments only.

Runtime projection remains generation-aware. An old-bound instance projects the predecessor's
eleven-coordinate set; a successor-bound instance projects the twelfth coordinate and derives
readable discussion ink, dim text and hairline roles when that bed moves off base. Unbound Readers
still receive no projection and retain the stylesheet literals.

*Boundary of this decision:* source registration stamps nothing. No recipe instance gained or
changed `runtime_flags.designStudio`; no binding was created or rotated, and no production SQL,
deployment, commit or push was performed. Activation remains an explicit owner release step.

*Evidence:* `readerShapeContractV2.mjs` (10/10), the predecessor
`readerShapeContract.mjs` suite (60/60), literal discussion preview registration, and exact
predecessor/successor registry resolution assertions.
