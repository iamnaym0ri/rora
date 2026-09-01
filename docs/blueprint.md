# Rora Variant Layer — Governing Architecture and Construction Blueprint v3

**Status:** Authoritative. Supersedes Blueprint v2 (2026-07-11), the pre-Fable stress-test handoff, and all earlier Variant Layer drafts.
**Date:** 2026-07-11
**Basis:** Blueprint v2 + Fable stress-test review + Fable final delta review. All P0/P1/P2 amendments from the final review are resolved *into* this text. Where v2 and v3 disagree, v3 governs.
**Consumers:** Executor agents (Claude Code for backend/deep frontend, Codex/Claude Design for visual layer), phase by phase. Each phase section in Part II is written to be extractable as a standalone implementation brief together with Part 0 and the Part I sections it names.

---

# Part 0 — Governance and Executor Rules

## 0.1 Authority and evidence

- Repository and live-state claims derive from `phase-00-variant-layer-deep-system-recon.md` and `phase-00-inter-verse-resource-and-rora-support-recon.md`. This blueprint is a construction spec, not a fresh audit. Where implementation reveals the recon or this spec to be wrong about current code, the executor records the discrepancy in the phase report and the decision log; it does not silently improvise.
- This document changes only through **versioned decision-log entries** (0.2). Implementation drift without a log entry is a RED condition.

## 0.2 Decision log (pre-seeded)

Maintained at `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/variant-layer/DECISIONS.md`. Format: `D-nnn | date | decision | reason | supersedes`. Pre-seeded entries resolving the final review:

- **D-001** Phase 4A/4B produce contracts + polish only; layout registry, adapter registration, and compiler disposition rejection live in Phase 6. (Resolves the 4A↔6 dependency inversion.)
- **D-002** All existing Verses backfill to relationship contract `legacy_open` (permissive superset; never selectable in Creator; migration away is one-way). New Verses created before Creator v2 also stamp `legacy_open`. (Resolves resolver's missing input.)
- **D-003** Per-Verse single-writer rule: a Verse's `config_authority` is `legacy` or `canonical`, never both writable. Cutover of the existing admin-config PATCH happens in Phase 3; eager canonical backfill of all Verses closes Phase 3.
- **D-004** Production release gate is **Phase 11**, not Phase 16. Pilots go live to real users on Phase 11 GREEN; Phases 12–16 run against a live product.
- **D-005** The two known auth gaps (Channel Hub `markChannelRead` membership/read-policy; delete-pin ownership scoping) are fixed in Phase 4A.
- **D-006** Phase 7 ships a minimal owner layout switcher (thin slice of the Phase 9 Layout section) so its exit criterion is owner-facing and honest.
- **D-007** Each Phase 12 recipe subphase splits into gate **i (Variant-compatible)** and gate **ii (Variant-expressive)**. The per-recipe alternative layout is required-by-default and deferrable per recipe only by explicit decision-log entry.
- **D-008** Phase 14 is an audit/certification pass. Resource-slot construction is owned by 12x-i via each recipe's Shape Contract `resourceSlots`.
- **D-009** Purge/visibility: implement minimal real purge in Phase 9 (discovery/search cache removal + share-preview invalidation) and expose the visibility control through it. Exposure-*increasing* transitions (private→public) require an explicit confirmation summary but are not purge-gated.
- **D-010** Layout Profile registry is **code-first** (like the existing resource-pack registry: static definitions validated at module load, one certified version active per key). No DB admin surface for profiles in MVP. Certification status changes are code deploys recorded in the decision log.
- **D-011** Idempotency: client-generated UUID per user intent; stored on the revision; unique per (verse, key); duplicate calls return the existing revision with `replayed=true`.
- **D-012** Canonical config materialization is **eager** for all Verses at Phase 3 close, after parity verification. The `builder_config` translation shim survives only as backfill generator and drift checker until sunset.
- **D-013** Disposition inheritance precedence and `baseProfileKey` cycle rules are as pinned in §4.4; role filtering may only hide/limit, never move.
- **D-014** Config Core validation activates in layers: L0 schema (Phase 2) → L1 resolver/relationship envelope (Phase 3) → L2 recipe contract (per recipe, as contracts freeze) → L3 capability enforcement (Phase 8). Phase exit criteria state active layers explicitly.

## 0.3 Architecture decisions that must not drift

1. Recipe Shape Contracts are executable — compiler-consumed data with generated tests. Prose-only contracts are forbidden.
2. Actor-controlled invalid configuration is **rejected at write time**; resolver clamping is reserved for external constraints and is always surfaced via `activeClamps[]`.
3. High-impact mutations are atomic in **one Postgres RPC** (CAS + config + revision + event). Sequential Node writes for these paths are forbidden.
4. Rollback is always a **new forward revision**. Revision and event history are append-only, enforced by trigger.
5. Variant Preset v1 stays slim (§8). No `supportPostureKey` / `scaleProfileKey` until those systems have real runtime meaning.
6. Rora Support services are **not** Verse roles and never enter the role enum or capability projection.
7. The Recipe Runtime Model owns queries, server data, semantic state, drafts, and actions. Slot presentations never fetch independently.
8. Global window-event recipe command bridges are removed during each recipe's modernization; the action registry replaces them.
9. Layout Profiles never own permissions, Resource visibility, signed access, or business rules.
10. Resource Core remains same-Verse / local-resource-first. Direct cross-Verse Resource Core access is permanently rejected.
11. The event foundation stays a table + Realtime + one poller until a real consumer demands more.
12. Forty-two layouts are a ceiling and a vision, never a completion gate.
13. Operational catalogs describe current truth; roadmaps describe future vision; the two are never merged in owner-facing surfaces.
14. Every phase is independently reported and gated; no work proceeds past a RED.
15. A Verse is never dual-writable (D-003).
16. Only certified Layout Profile versions may be applied to production Verses.
17. Compatibility with relationship contracts is declared **once**, on the Recipe Shape Contract; presets may narrow, never widen.
18. `payload_version` remains compiled-projection version only; `config_revision` is the sole configuration authority.

## 0.4 Executor agent rules

1. Read Part 0, the phase brief, and the Part I sections the brief names before writing code. If a named dependency phase is not GREEN, stop and report.
2. Scope is the brief's Work list. Adjacent problems discovered en route are recorded as **Open risks / Deferred work** in the report, not fixed opportunistically, unless they block the exit criteria.
3. **Live-data policy:** no writes to live/production Supabase data without explicit human approval recorded in the report. Aggregate read-only probes are permitted and must print only counts/tallies. Staging/local data is unrestricted.
4. Schema changes ship as forward-only SQL migration files under `backend-logic/scripts/sql/` with the date-prefixed naming already in use. Every new table gets its append-only/RLS posture stated in the migration comment.
5. New Postgres functions for Config Core are `SECURITY DEFINER`, execute revoked from `anon` and `authenticated`, callable only by the backend service role.
6. Every new verse-scoped Express route is registered in the route–capability registry (§7.4) at creation, even during the owner-only era.
7. Tests: extend the existing contract-test culture (`node backend-logic/tests/*.mjs`, frontend `__tests__/*.contract.mjs`). Generated tests (§3.5) live beside hand-written ones and are regenerated, never hand-edited.
8. Reports follow §0.5 and write to the Supabase `agent_docs` table under the phase's `doc_key`.

## 0.5 Reporting discipline

Every phase (and 12x gate) produces one report with exactly these sections, in order: **Scope completed · Files/schemas/routes changed · Contract decisions made · Tests run with exact results · Browser/staging proof · Live-data writes performed or explicitly none · Regressions found/fixed · Open risks · Deferred work · Exit-gate verdict.**

Verdicts: **GREEN** (all exit criteria met) · **YELLOW** (usable; explicitly blocks named dependent phases) · **RED** (contract or safety failure; stop).

Reports are evidence, not essays: target ≤ 250 lines. Reporting effort must not exceed ~10% of phase effort. Doc keys follow `variant_layer_phase_XX_<slug>_report` (e.g., `variant_layer_phase_02_config_core_report`).

---

# Part I — System Architecture

## 1. System map

```text
Rora Platform Safety and Infrastructure Boundary
│
├── Recipe Definition System (code-first)
│   ├── Archetype contract
│   ├── executable Recipe Shape Contract        §3
│   ├── semantic slots + mutation envelope      §4
│   ├── capability ceiling                      §7
│   └── declared-once relationship compat       §5
│
├── Variant Configuration System
│   ├── canonical Verse configuration           §9   (verse_configs)
│   ├── immutable revisions                     §12  (verse_config_revisions)
│   ├── slim Variant Preset                     §8
│   ├── Layout Profile (code registry)          §15
│   ├── Design Profile                          §17
│   ├── relationship contract + participation   §5–6
│   ├── recipe Mode                             §21
│   └── Configuration Resolver                  §10
│
├── Verse Runtime System
│   ├── Recipe Runtime Model + action registry  §14
│   ├── slot adapters + layout composition      §15
│   ├── presentation components
│   └── capability-aware controls               §7
│
├── Control Surfaces
│   ├── Verse Creator v2                        §18
│   └── Adaptive Command Panel v2               §19
│
├── Local Resource Core (unchanged boundary)    §20
│
└── Lightweight Operational Foundation          §13
    ├── verse_events outbox + Realtime invalidation
    ├── one polling worker (notices, purge, rollups)
    ├── unified purge pipeline
    └── drift + storage accounting
```

Deferred systems (Exchange, durable Support, Scale enforcement, approvals) attach to these boundaries later per Part III; nothing in Part I depends on them.

## 2. Final terminology

| Term | Meaning |
|---|---|
| Recipe Shape Contract | Executable, versioned declaration of a recipe's invariants, slots, envelopes, and ceilings |
| Semantic Slot | A meaningful capability/surface of a recipe, independent of visual placement |
| Disposition | Where a slot lives in a given layout at a given breakpoint |
| Variant Preset | Versioned bundle of backed defaults for a recipe |
| Layout Profile | Versioned, certified arrangement of semantic slots across breakpoints |
| Design Profile | Persisted semantic visual configuration |
| Relationship Contract | Migration-locked social envelope chosen at creation (§5) |
| Participation Policy | Validated values for admission/reading/contribution/publication/invitations/moderationAssist |
| Configuration Core | verse_configs + revisions + events + resolver + mutation RPC |
| Effective Configuration | Deterministic resolver output for one Verse |
| Active Clamp | Visible external constraint limiting previously valid configuration |
| Runtime Model | Recipe-owned data, semantic state, queries, and actions above layout composition |
| config_authority | Per-Verse writer flag: `legacy` or `canonical` (D-003) |

The word `variant` is never reused in persisted contracts for layouts, CSS overlays, or presentation choices.

## 3. Executable Recipe Shape Contract

### 3.1 Shape

Code-first module per recipe under `backend-logic/verseArch/shapeContracts/`, validated at load (same pattern as the pack registry):

```js
{
  recipeKey, recipeVersion, contractVersion,
  identity: { archetypeKey, defaultSurface },
  requiredSurfaces: [], optionalSurfaces: [],

  semanticSlots: [{
    key,                    // e.g. 'channel_navigation', 'reading_view'
    requirement,            // required_visible | required_reachable | optional_visible | optional_shelvable
    dataOwner,              // runtime-model domain that feeds it
    capabilityDependencies, // capabilities that make it meaningful
    allowedDispositions,    // subset of §4.2
    setupRule,              // none | auto_unshelve_while_setup_incomplete
    loadPolicy              // eager | on_reveal
  }],

  behaviorInvariants: [],   // machine-checkable where possible; else named certification checks
  dataContracts: [],        // references to existing metadata guards
  capabilityCeiling: [],    // max grantable capabilities inside this recipe
  compatibleRelationshipContracts: [],  // declared HERE only (§0.3.17)
  participationEnvelope: {},// allowed value sets per policy field
  resourceSlots: [],        // §20.2 — required for contract freeze
  setupContract: {},
  mutationEnvelope: {},     // which config paths are owner-mutable and their bounds
  canonicalDispositions: {},// the canonical layout's slot dispositions (base + breakpoints)
  runtimeAdapter,           // registration key for the recipe's slot adapter set
  controls: []              // Command Panel control declarations (§19.3)
}
```

### 3.2 Enforcement points (all machine-executed)

1. **Registry load:** schema-validate every contract; duplicate keys, unknown dispositions, or cyclic references fail startup.
2. **Compiler:** every Layout Profile must reference a real `(recipeKey, contractVersion)`; every required slot must resolve a valid disposition on desktop/tablet/phone; required slots cannot be `shelved_preserved`; setup-ruled slots cannot remain shelved while setup is incomplete; declared surfaces/routes remain reachable; report/Resource entry points remain reachable.
3. **Adapter registration test:** every declared slot has a registered adapter; every registered adapter maps to a declared slot (bidirectional completeness, CI).
4. **Config Core L2:** mutation patches are checked against `mutationEnvelope` and `participationEnvelope`; violations reject with the violated rule name.
5. **Generated tests (§3.5)** run in CI per recipe.

### 3.3 Contract evolution

`contractVersion` changes are versioned product changes: affected recipe instances are marked drifted via the existing `verse_recipe_instances` drift machinery → compatible Layout Profiles are revalidated → incompatible profiles are decertified or migrated → affected live Verses stay pinned to their last-valid configuration until migration succeeds. Pinned Verses' owners see disabled controls with the §19.3 availability-reason machinery, never silent failure.

### 3.4 Contract creation loop (per recipe)

1. Current-state truth audit. 2. Provisional contract. 3. Time-boxed canonical polish (§16.4). 4. Contract freeze v1. 5. Runtime Model extraction. **5b. Post-extraction amendment window:** invariants exposed as merely visual may be amended via a versioned, decision-logged contract v1.x before layout design begins (final review P2). 6. Adapter registration + generated tests. 7. Canonical Layout Profile registration (Phase 6 or 12x-i machinery).

### 3.5 Generated tests

From each contract, generate: slot/adapter completeness; required-disposition-per-breakpoint resolution; shelving legality; setup auto-unshelve; capability-dependency presence; profile↔contract version compatibility; reachability of report/Resource/owner-management entry points.

## 4. Semantic slots, dispositions, inheritance

### 4.1 Requirement classes
`required_visible` (directly present) · `required_reachable` (inline/tab/drawer/overlay/secondary surface) · `optional_visible` · `optional_shelvable`.

### 4.2 Dispositions
`inline · stage · left_rail · right_rail · spine · tab · drawer · overlay · secondary_surface · shelved_preserved`.

### 4.3 Shelving rules
Shelving never deletes data. Shelving suspends `on_reveal` loading; unshelving may fetch asynchronously and the apply impact report discloses it. Setup-ruled slots auto-unshelve while setup is incomplete. Reporting, Resource access, and owner-management entry points can never be made unreachable.

### 4.4 Inheritance precedence (pinned; D-013)

Resolved disposition for slot S at breakpoint B under profile P:

1. Recipe `canonicalDispositions`: base, then B override.
2. `baseProfileKey` chain, flattened **root → leaf**: for each ancestor, base then B override.
3. Profile P: base, then B override.
4. Role/capability filtering **last**, and it may only hide or limit — never relocate.

Within every level, the breakpoint override beats base; later levels beat earlier levels. `baseProfileKey` chains must be acyclic, same-recipe, depth ≤ 3 — validated at registry load. The compiler validates the *resolved* table, so inheritance can never smuggle an illegal disposition.

## 5. Relationship contracts

### 5.1 The five contracts

Chosen at creation (Creator v2), migration-locked afterward. Each defines an **envelope**: the allowed value sets for participation policy, whether configuration delegation is permitted, and the discoverability ceiling.

| Contract | Intent | Envelope highlights |
|---|---|---|
| `owner_to_audience` | Owner publishes; others consume | publication: owner/delegates only; contribution: reactions/comments where recipe permits; no member structural rights; delegation: no; discoverability: up to public |
| `owner_with_members` | Members contribute; owner governs | contribution: members per recipe; publication: owner-configurable within recipe; delegation: no; discoverability: up to public |
| `shared_control` | Delegated administration | as `owner_with_members` + delegation: yes (admin capabilities grantable; owner approval reserved per §12.4); discoverability: up to public |
| `private_team` | Closed working group | admission: invite-only always; discoverability ceiling: unlisted (never public); contribution: members; delegation: no (v1) |
| `legacy_open` | Backfill-only superset (D-002) | permits everything the current system permits; never rejects or clamps a backfilled config; not selectable in Creator; one-way migration to a real contract available later |

The concrete envelope tables ship as code with the participation-policy schema in Phase 8; until then `legacy_open` semantics (permit-all) apply platform-wide, which makes L1 validation safe to activate in Phase 3 without behavior change.

### 5.2 Backfill rule (D-002)

All existing Verses, and all Verses created through the old Creator before Phase 10, are stamped `relationshipContractKey = 'legacy_open'` during canonical materialization. No inference from current privacy/governance is attempted — inference risks clamping a live Verse; the superset cannot.

## 6. Participation policy

Fields: `admission · reading · contribution · publication · invitations · moderationAssist`. Schema-validated inline object inside canonical config — **not** a registry (§8 rationale). New fields require a real backend enforcement path before they may exist in the schema. Envelope checking (against relationship contract and recipe `participationEnvelope`) is L2/Phase 8; violations reject at write with the violated rule.

## 7. Roles, capabilities, staged enforcement

### 7.1 Canonical Verse roles
`owner · administrator · moderator · steward · contributor · member · guest`. Rora Support services are not Verse roles (§0.3.6) and authenticate only through the future broker context.

### 7.2 Capabilities (v1 set)

```text
verse.config.design.manage      verse.config.layout.preview
verse.config.layout.apply       verse.config.policy.manage
verse.config.policy.approve     (owner-only, never delegatable)
verse.members.invite            verse.members.roles.manage
verse.moderation.review         verse.resources.manage
```

### 7.3 Staged enforcement (D-014, final-review Q9)

- **Phase 2:** `requireCapability(cap)` middleware skeleton exists. All new Config Core routes are registered and hard-coded **owner-only**. No delegation of any kind.
- **Phase 4A:** the two known auth gaps are fixed where the code is already open: `markChannelRead` gains active-membership + channel read-policy verification; delete-pin gains ownership/manager scoping. Contract tests added for both.
- **Phase 8:** canonical capability resolver projects existing role aliases into capabilities; middleware swaps from owner-only map to resolver output; route coverage CI asserts every verse-scoped route declares a capability or an explicit `public`/`auth_only` classification; UI consumes the same resolver output; exhaustive security matrix (§23.3) passes.

### 7.4 Route–capability registry

A single code module lists every verse-scoped route → declaration. CI fails if an Express route mounted under verse scope is absent from the registry. Introduced Phase 2; enforced from Phase 2 for new routes, from Phase 8 for all routes.

## 8. Slim Variant Preset v1

```js
{
  key, version, recipeKey,
  defaults: {
    layoutProfileKey,
    designProfileKey,
    participationPolicy: { admission, reading, contribution,
                           publication, invitations, moderationAssist },
    recipeModeKey,
    starterPackKey,
    setupPlanKey
  }
}
```

Presets are code-first, load-validated, one active version per key. Presets may **narrow** the recipe's compatible relationship contracts, never widen (§0.3.17). No `supportPostureKey`/`scaleProfileKey` until backed (§0.3.5).

**Provenance:** canonical config stores origin preset key/version; UI may show "Started as Creator Fan Hub · Customized" when current selections differ from origin defaults.

**Switching classes:** compatible visual/policy change → previewed + transactional; rights/governance change → transactional with impact report (approval only when delegation exists); relationship/recipe boundary → `migration` class, never a casual switch. Preset switching uses three-way merge (old defaults / new defaults / owner overrides); conflicting paths are surfaced and resolved explicitly before apply.

## 9. Canonical Verse configuration

### 9.1 Document shape (stored as `verse_configs.config` jsonb)

```js
{
  schemaVersion,
  identity: { archetypeKey, recipeKey, recipeVersion, recipeContractVersion },
  origin:   { variantPresetKey, variantPresetVersion },   // or legacy translation marker
  relationshipContractKey,
  participationPolicy: { ... },
  recipeModeKey,
  layoutProfile: { key, version },
  designProfile: { key, version, instanceTokens },        // bounded owner tokens only
  overrides: { ... }                                      // normalized, envelope-checked
}
```

Identity fields are immutable outside the `migration` mutation class (existing `detectRecipeIdentityChange` remains the guard). Creation-only starter/setup provenance stays linked to the recipe instance, not treated as mutable config.

### 9.2 Tables (Phase 2 migrations)

```sql
verse_configs (
  verse_id uuid PK REFERENCES verses,
  schema_version int NOT NULL,
  config jsonb NOT NULL,
  config_revision bigint NOT NULL,          -- monotonic per verse, starts at 1
  effective_hash text NOT NULL,             -- sha256 over sorted-key canonical JSON of resolver output
  config_authority text NOT NULL CHECK (config_authority IN ('legacy','canonical')),
  updated_by uuid, updated_at timestamptz
)

verse_config_revisions (
  id bigint identity PK,
  verse_id uuid NOT NULL,
  revision bigint NOT NULL,
  parent_revision bigint,
  actor_type text NOT NULL, actor_id uuid,
  mutation_class text NOT NULL,             -- §11.4
  touched_paths text[] NOT NULL,            -- JSON pointers
  patch jsonb NOT NULL,
  before_config jsonb NOT NULL, after_config jsonb NOT NULL,
  before_hash text, after_hash text,
  impact jsonb,                             -- impact report snapshot
  side_effect_class text NOT NULL,          -- none | compensable | irreversible
  rollback_of bigint,                       -- set when this revision is a forward rollback
  idempotency_key text,
  created_at timestamptz DEFAULT now(),
  UNIQUE (verse_id, revision)
)
-- unique partial index: (verse_id, idempotency_key) WHERE idempotency_key IS NOT NULL
-- append-only trigger: reject UPDATE and DELETE
```

Approval columns (`proposed_by`, `base_revision`, `approval_status`, `approved_by`) are **reserved** in the schema but unused until the deferred approval workflow (§12.4).

### 9.3 Source of truth and single-writer rule (D-003)

- Canonical configuration is the only modern writable source. The compiler reads canonical config exclusively; legacy Verses reach it through the pure translation shim until backfill.
- `config_authority='canonical'` ⇒ every config write goes through the Config Core RPC; the legacy PATCH path refuses (HTTP 409 with migration message) — in practice the PATCH handler itself is rewritten in Phase 3 to *call* Config Core, so owners never see the refusal.
- `config_authority='legacy'` exists only between Phase 2 schema landing and Phase 3 backfill completion, and as an emergency per-Verse rollback flag until sunset.
- No consumer ever reads and merges both sources. `compiled_payload` remains derived output; `payload_version` remains projection version only; `verse_recipe_instances` remains recipe snapshot/drift truth.

### 9.4 `builder_config` sunset

1. Phase 1 inventories every reader **and writer** of `builder_config`.
2. Phase 3 rewrites the sole live writer (admin-config PATCH) onto Config Core and eagerly backfills all Verses to canonical (D-012), with per-Verse parity verification (§22.3).
3. After backfill, `builder_config` is frozen (no writes); the nightly drift job compares `hash(translate(builder_config))` to `effective input hash` per Verse and alerts on mismatch — this now only detects backfill errors.
4. Sunset milestone (end of Phase 3 + one stable week): CI grep/static rule bans direct `builder_config` writes; readers that consult it for config-shaped decisions are migrated to resolver output or compiled projection per the Phase 1 inventory checklist.
5. Column physically dropped in a cleanup migration after Phase 11 GREEN.

## 10. Configuration Resolver

Pure, deterministic, never writes. **Inputs:** platform constraints, archetype contract, Recipe Shape Contract, relationship contract, canonical config, selected Layout/Design profiles, external entitlement/service constraints. **Outputs:** effective configuration, effective capabilities, resolved slot dispositions (post-inheritance, §4.4), semantic design tokens, `activeClamps[]`, feature availability with reasons, provenance, deterministic `effective_hash`.

Rules: actor-controlled envelope violations never reach storage (they were rejected at write); clamps carry machine-readable reasons and surface in the Command Panel; unknown profile/contract versions fail closed or route to an explicit pinned-compatibility path; same inputs ⇒ same output ⇒ same hash.

**Validation layering (D-014):** L1 (Phase 3) validates structure + relationship envelope — which under universal `legacy_open` is permit-all, so activation is behavior-neutral. L2 activates per recipe as its contract freezes. L3 capability results become authoritative in Phase 8.

**Golden tests:** snapshot resolver output for every supported `(recipe × preset × relationship contract)` tuple plus every backfilled live Verse's input set. Any diff requires explicit review approval. Harness lands in Phase 3.

## 11. Mutation protocol

### 11.1 Flow

```text
Request → authorize actor (owner-only until Phase 8; resolver after)
        → validate schema (L0)
        → reject envelope violations (L1/L2 as active)
        → check rate limit (Node primary)
        → run resolver on candidate → impact report
        → preview/confirm where mutation class requires
        → CALL apply_verse_config_mutation RPC   (single transaction)
             CAS: verse_configs.config_revision = expected_revision
             write config (+authority check)
             insert revision (idempotency conflict → return existing, replayed=true)
             insert verse_events row(s)
        → on commit: Realtime notify → clients refetch scoped endpoints
```

### 11.2 RPC contract (Phase 2)

`apply_verse_config_mutation(p_verse_id, p_expected_revision, p_actor_type, p_actor_id, p_mutation_class, p_patch, p_before_config, p_after_config, p_after_hash, p_touched_paths, p_impact, p_side_effect_class, p_idempotency_key, p_rollback_of, p_events jsonb[])` → `(revision bigint, replayed boolean)`.

Raises typed errors: `stale_revision` (CAS miss), `authority_violation` (Verse not canonical), `rate_limited` (DB backstop: > N revisions per verse per minute). Node computes before/after/hash/impact; the RPC is the only writer. `SECURITY DEFINER`; execute revoked from `anon`/`authenticated` (§0.4.5). A sibling `apply_verse_config_rollback` wraps the same function with inverse-patch construction server-verified against the target revision.

### 11.3 Idempotency (D-011)

Client generates one UUID per user intent (not per retry). Stored on the revision; unique `(verse_id, idempotency_key)`. Duplicate call returns the existing revision, `replayed=true`, and re-emits no events. No TTL at current scale.

### 11.4 Mutation classes

`instant` (bounded design tokens; client previews locally, **commits on control release** — never per-drag-tick — persisting through the full revision protocol) · `previewed` (layout, navigation, density) · `transactional` (participation, visibility, policy; composition-affecting recipe-Mode changes are at least previewed/transactional) · `approval_required` (reserved; §12.4) · `migration` (relationship/recipe identity) · `unsupported` (no exposed control; §19.3 reason shown).

### 11.5 Rate limits

Per-Verse and per-actor windows in Node (higher allowance for `instant`); DB backstop in the RPC. Preview operations are separately limited and create no revisions.

## 12. Revisions, rollback, approvals

### 12.1 Rollback
Always a new forward revision with the inverse configuration change; `rollback_of` links it. History is never rewritten (trigger-enforced). Rolling back to a decertified profile version is refused with a suggested certified replacement.

### 12.2 Side-effect classes
`none` (pure config) · `compensable` (inverse config + declared compensation job queued via verse_events) · `irreversible` (config restored; external effects — seeded content, completed purges — are not undone, and the impact report says so **before** the original apply).

### 12.3 Impact report
Shown before `previewed`/`transactional`/`migration` applies: moved slots, drawer/overlay transitions, shelved sections + async-refetch consequences, breakpoint changes, side-effect/rollback class, and confirmation that permissions and durable data are unchanged (for layout applies).

### 12.4 Approval workflow — deferred, spec reserved
Activates only when `shared_control` delegation is in real use. When built: a change request records base revision + touched paths; intervening revisions not touching those paths ⇒ auto-rebase; conflicts ⇒ invalidate + one-click re-proposal; `verse.config.policy.approve` is owner-only and never delegatable. Until then, `approval_required` controls simply do not render for non-owners.

## 13. Events, invalidation, notices, purge

### 13.1 `verse_events` (Phase 2)

```sql
verse_events (
  id bigint identity PK,
  event_version int NOT NULL,
  verse_id uuid NOT NULL, recipe_key text, recipe_instance_id uuid,
  actor_type text, actor_id uuid,
  event_type text NOT NULL,                -- e.g. config.applied, layout.applied,
                                           -- policy.changed, member.notice,
                                           -- purge.requested/.completed/.failed
  subject_type text, subject_id text,
  privacy_class text NOT NULL,             -- internal | member_visible | owner_visible
  config_revision bigint,
  payload jsonb,                           -- identifiers + bounded metadata; never raw content
  occurred_at timestamptz DEFAULT now()
)
event_consumer_cursors ( consumer_name text PK, last_event_id bigint, updated_at )
-- append-only trigger on verse_events
```

Inserted transactionally with mutations via the RPC (this *is* the outbox). Not a bus; not per-service subscriptions; no delivery machinery beyond the two consumers below (§0.3.11).

### 13.2 Consumers

1. **Supabase Realtime** — broadcast on channel `verse:{verseId}` with `{eventType, subjectType, configRevision}`. Clients compare `configRevision` to their loaded revision and refetch the scoped endpoint on mismatch. Event payloads are never treated as authoritative state and never contain private content.
2. **One polling worker** — durable cursor over `verse_events`, batch reads, idempotent handlers for: member notices, purge jobs, analytics rollups, future support checks. At-least-once semantics; handlers must tolerate replay.

### 13.3 Member notices
Rights-affecting revisions (`transactional` touching participation/visibility) emit `member.notice` events with `privacy_class='member_visible'`. **The member-facing viewing surface ships in Phase 9** (a lightweight Verse notices affordance) — the event type alone is not the feature.

### 13.4 Unified purge pipeline (D-009)
Subject-scoped purge driven by events: visibility transition public→restricted enqueues `purge.requested`; the worker removes the Verse from discovery/search caches, invalidates share previews, deletes cached derived data, and writes `purge.completed`/`purge.failed` audit events. The same pipeline later serves support consent-withdrawal deletion. The Panel's visibility control ships through this pipeline in Phase 9; private→public transitions are not purge-gated but require an explicit exposure confirmation summary. Any *future* control whose safety depends on unproven purge coverage remains `unsupported` with a reason.

## 14. Recipe Runtime Model and state taxonomy

### 14.1 Runtime Model
One provider per modernized recipe, mounted **above** the layout switch point. Owns: queries + cache, server data, semantic navigation state (active channel/work/lane/topic/entry/view), composer drafts, actions, permission-aware results, Resource adapters. Slot presentations render from the model and never fetch the same data independently.

### 14.2 State taxonomy (certified against, never promised beyond)
- **Server data** — survives everything (model-owned).
- **Semantic state** — survives layout switch by design; reflected in the URL where it names a location. Composer drafts are semantic state.
- **Presentation state** — scroll, hover, open accordions, transient drawers — allowed to reset on layout switch. No universal UI-state preservation is promised anywhere in owner-facing copy.

### 14.3 Action registry
Per-Verse action registry inside the Runtime Model replaces every global window-event bridge (`rora:reader-action`, `rora:showcase-action`, `rora:collection-atlas-action`, keydown bridges). Command Panel dispatches into the registry. Registration is mount-independent; preview/double-mount cannot double-fire or drop commands. Bridge removal is part of each recipe's modernization gate (§0.3.8).

## 15. Layout Profile architecture

### 15.1 Profile definition (code registry; D-010)

```js
{
  key, version, recipeKey, recipeContractVersion,
  status,                       // draft | certified | deprecated | decertified
  baseProfileKey,               // optional; same recipe; acyclic; depth ≤ 3
  supportedRecipeModes: [],
  dispositions: { base: {slotKey: disposition}, tablet: {...}, phone: {...} },
  navigationProfile, densityProfile,
  blockPresentationProfiles: {},
  accessibilityContract,
  certificationVersion
}
```

Registry validated at load; only `certified` versions are appliable to production Verses; the apply path re-checks status inside Config Core.

### 15.2 Boundaries
A profile may change: slot arrangement, navigation presentation, density, rail/drawer/tab/overlay usage, optional-section visibility, block presentation, breakpoint mapping. It may never change: permissions, relationship contract, content ownership, moderation authority, Resource visibility or signed access, recipe identity, durable data.

### 15.3 Shared grammar
`topbar · stage · rails · spine · tabs · drawer · overlay · caption · setup strip · resource-shelf container behavior · floating actions`. Grammar primitives carry no recipe meaning; recipe slot adapters map slots into them. **Budgeting truth:** adapters and presentation components are the majority of per-recipe work; grammar amortizes the responsive shell and drawer/tab plumbing, roughly a third of the surface. Reuse is taken where designs naturally share it and never imposed by altering an approved design.

### 15.4 Preview
Ephemeral, side-effect-free, current config + candidate patch, rendered with the current viewer's capabilities via the same Runtime Model in a preview container. Never cached as shared imagery containing member/private data. Cross-session persistent drafts are deferred.

### 15.5 Apply
Certified check → impact report (§12.3) → `previewed`-class mutation through Config Core → Realtime invalidation → history entry with forward-rollback available.

## 16. Layout catalog strategy

### 16.1 Targets
Pilots (Channel Hub, Reader): canonical + 2 certified alternatives each. Every other recipe: canonical + 1 certified alternative — **required-by-default, deferrable per recipe only via decision-log entry (D-007)**. Long-term ceiling: canonical + 5 per recipe, produced by demand in program L1. Forty-two is never a gate (§0.3.12).

### 16.2 Rollout order
1 Channel Hub · 2 Reader · 3 Discovery Loop (hardest monolith: media, rails, transparency, JS breakpoints) · 4 Showcase Wall · 5 Collection Atlas · 6 Open Hours · 7 Hearth (6–7 may swap to exploit shared Hybrid Club foundations).

### 16.3 Claude Design inputs
Before designing any alternative family: the frozen contract, semantic slots + behavior contracts, allowed presentation ranges, breakpoint requirements, the whole planned layout family, and the reuse strategy. Rora visual doctrine binds all profiles: public surfaces dark/atmospheric/curated; owner panel deeper black/sharp/authoritative; never light-SaaS defaults.

### 16.4 Polish time-box
"Canonical mass polish" inside each recipe's loop is scoped **in writing in the subphase brief** before work starts (target: the canonical experience is presentable and coherent at all breakpoints and states — not a redesign) and is time-boxed. Polish-scope expansion requires a decision-log entry.

## 17. Design Profile

**MVP:** harden what already persists — palette/accent, surfaces, density, typography and navigation style where real. Requirements: every no-op control removed or wired; semantic token validation; protected contrast; focus visibility; reduced-motion baseline; bounded owner `instanceTokens`. **Later (Phase 13 completes MVP hardening; v2 tokens are post-MVP):** broader typography/icon/radius/media/motion profiles and deeper recipe-CSS token extraction — never flattening recipe visual identity.

## 18. Verse Creator v2

Flow: choose recipe → choose relationship contract (the four real contracts; `legacy_open` absent) → choose compatible Variant Preset → preview initial Layout Profile → choose Design Profile → review participation policy → starter/setup where applicable → locked/mutable contract summary (recipe-locked · migration-locked · owner-mutable · role-dependent · platform-constrained) → compile preview → **atomic ID-first creation**.

ID-first: the Verse UUID exists before compilation/persistence (client-generated or single creation RPC); the post-insert payload restamp and its partial-failure window are eliminated. Truth rule: every displayed Creator control persists, affects runtime, and behaves per its stated mutability class — decorative behavior/motion/safety options are removed until backed. No universal Scale control until observation exists (§21).

## 19. Adaptive Command Panel v2

### 19.1 Providers
Existing provider architecture is preserved. Added: generic control manifest provider (from Shape Contract `controls`), history/rollback provider, notices surface. Recipe procedural providers remain adapters. Future Exchange/Support providers attach only when those systems are real.

### 19.2 Groups
Appearance · Layout & navigation · Participation · Members & roles · Recipe functionality · Resources · Moderation · Setup/readiness · History & rollback · Notices.

### 19.3 Control declaration
Each control declares: ID + domain path, kind, required capability, allowed values/schema, mutation class, preview requirement, side-effect class, rollback support, dependencies, audit event, and **availability reason** (used for `unsupported`, clamped, pinned, and purge-gated states — owners always see *why* a control is off).

### 19.4 Role views
Members: permitted recipe actions + notices, no Verse configuration. Moderators: reporting/enforcement + bounded moderation settings. Administrators: delegated configuration only where capabilities permit (post-Phase 8, `shared_control` only). Owners: all permitted controls, history/rollback, active clamps.

## 20. Resource Core integration

### 20.1 Boundary — unchanged
Same-Verse, local-first; owns types, storage, visibility, signed access after permission evaluation, local attachments, reporting/moderation, archive/delete/restore. Layout moves Resource *presentation* only.

### 20.2 Semantic Resource slots
Declared in each Shape Contract's `resourceSlots` and **built in that recipe's 12x-i gate (D-008)**: Verse Library · Channel materials · Hearth materials · Open Hours main/cadence materials · Reader work references · Showcase work materials · Collection Atlas entry/sources · Discovery Loop signal/reference Resources. Headless reuse (data hooks, access opener, signed flow, attach/detach, report builder, import preview, invalidation) is shared; visual shelves/cabinets stay recipe-owned.

### 20.3 Provenance and storage accounting
When user-pack Exchange (E1) is approved: dedicated immutable provenance table/columns with no ordinary update path; display copy in metadata permitted, table is truth. **Now:** track per-Verse Resource storage bytes at write time so future Scale/entitlement logic has history (lands in Phase 14 audit if not earlier).

## 21. Mode and Scale

MVP: preserve existing recipe Modes; composition-affecting Mode changes are `previewed`/`transactional`; no decorative universal Scale control anywhere. Future ladder (program M1): observed metrics → explainable recommendation → owner approval → enforced operational profile → entitlement/pricing. Mandatory safety is never scale-gated or paywalled.

## 22. Legacy and migration

### 22.1 Classification (Phase 1)
Every Self-Verse row → one of: direct modern instance · deterministic backfill · pinned legacy · inconsistent/corrupt requiring repair. The nine identity-less rows are classified first; uncertain rows pin to the legacy runtime lane. No automatic migration of unknown state.

### 22.2 Canonical materialization (Phase 3; D-012)
Eager backfill for all Verses: `translate(builder_config)` → canonical config, `relationshipContractKey='legacy_open'` (D-002), `layoutProfile` = the recipe's reserved canonical identifier, legacy `variant` → `origin` provenance, `recipeModeKey` preserved verbatim, revision 1 initialized with `mutation_class='migration'`, `config_authority='canonical'`.

### 22.3 Parity verification (per Verse, before authority flip)
Recompiling from canonical must produce a compiled payload **semantically equal** to the current one on a defined field list: manifest recipe identity, runtime defaults/default surface, routes, region policy, block kinds, design tokens, capabilities flags. Byte equality is not required (timestamps/restamps differ); the field list is the parity contract and is frozen in the Phase 3 report.

### 22.4 Safe rollout
Recipe-by-recipe enablement flags; per-Verse `config_authority` flip-back as emergency fallback until sunset; old compiled/runtime fallback lane retained behind a rollout switch until Phase 11 GREEN; staging proof before any live enablement.

## 23. Testing strategy

1. **Generated contract tests** (§3.5) per recipe.
2. **Resolver golden tests** — exhaustive over supported (recipe × preset × relationship) plus all live-Verse input sets.
3. **Security exhaustive matrix** — relationship × participation × role × capability. Pairwise is forbidden here.
4. **Visual/behavior combinatorial** — pairwise/risk-selected over layout × design × breakpoint × density × role.
5. **State tests** — server data preserved; semantic state + drafts survive recomposition; presentation reset permitted; no duplicate queries; actions fire exactly once; no window-event firing remains post-modernization.
6. **Mutation tests** — stale revision; duplicate idempotency (replayed=true, no double events); forced mid-RPC failure proves zero partial writes; append-only enforcement; rollback-as-forward-revision; side-effect classes; rate limits; authority violations.
7. **Privacy/lifecycle** — viewer-scoped preview; purge completion on visibility restriction; member notices delivered and visible; signed access unchanged across layout switches; shelved data preserved; legacy re-entry.
8. **Regression** — predefined Verses; Rora Main consumers; sharing/re-entry/default surface; Resource Core; moderation; Command Panel launcher/provider pipeline.
9. **Staging proof** — no phase is product-grade without browser + staging/live-safe proof appropriate to its risk.

---

# Part II — Phase Split (corrected and final)

Dependency shape:

```text
P0 → P1 → P2 → P3 → P4A ┐
                   P4B ─┼→ P5 → P6 → P7 → P8 → P9 → P10 → P11 (RELEASE)
                                                        ↓
                         P12A..E (i→ii each) → P13 → P14 → P15 → P16 (program close)
```

---

## Phase 0 — Final Architecture Freeze

**Goal:** make this blueprint the single governing specification.
**Work:** confirm D-001…D-014 in `DECISIONS.md`; record accepted/rejected review items; freeze terminology, MVP boundary, and phase order; mark v2 and earlier drafts superseded; publish the doc_key map for all phases.
**Non-goals:** no code, no schema, no design.
**Exit:** one authoritative blueprint; zero unresolved contradictions on source of truth, transactionality, contract enforcement, phase dependencies, or release gate; the Phase 1 brief is extractable verbatim.
**Report:** `variant_layer_phase_00_freeze_report`.

## Phase 1 — Compatibility, Legacy, and Terminology

**Depends on:** P0. **Part I refs:** §2, §5.2, §22.1.
**Work:**
- Classify all Self-Verse rows per §22.1; resolve the nine identity-less rows first; pin uncertain rows.
- Deterministic recipe-identity backfill where classification permits.
- Verify the seven recipe keys against catalog/compiler truth.
- Freeze final persisted field names (`layoutProfile`, `relationshipContractKey`, `configRevision`, …); document every existing `variant`/`data-variant` collision and its disposition.
- Define the legacy `variant` → origin-provenance translation table.
- **Reserve canonical Layout Profile identifiers** per recipe (names only — no registry; D-001).
- **Inventory every `builder_config` reader and writer** (the writer list is the Phase 3 cutover checklist; the reader list is the sunset checklist).
- Record the relationship-contract backfill rule (D-002) as data, ready for Phase 3.
- Define rollout flags and the legacy fallback lane.
**Tests:** classification idempotency; zero recipe-identity mismatches post-backfill; legacy re-entry; recompile of untouched Verses produces no semantic change; catalog/compiler consistency suites still green.
**Exit:** every Self-Verse classified; modern instances deterministic; pinned rows behave safely; writer/reader inventory complete; no undocumented naming collision.
**Report:** `variant_layer_phase_01_compatibility_report`.

## Phase 2 — Canonical Configuration Database Core

**Depends on:** P1. **Part I refs:** §9.2, §11, §12.1–12.2, §13.1, §7.3–7.4.
**Work:**
- Migrations: `verse_configs`, `verse_config_revisions` (+ approval-reserved columns, idempotency index, append-only trigger), `verse_events` (+ trigger), `event_consumer_cursors`.
- `apply_verse_config_mutation` and `apply_verse_config_rollback` RPCs per §11.2 (SECURITY DEFINER, execute revoked from anon/authenticated, typed errors, DB rate backstop).
- ID-first creation strategy implemented in the creation path (§18).
- Node mutation service skeleton: L0 schema validation, rate limiting, impact-report scaffolding.
- `requireCapability` middleware skeleton + route–capability registry (§7.4); **all new Config Core routes registered and owner-only**.
- Idempotency semantics per D-011.
**Non-goals:** no resolver, no layouts, no approvals, no Creator/Panel changes, no cutover of the legacy PATCH (that is Phase 3).
**Tests:** concurrent-mutation race (CAS loser gets `stale_revision`); duplicate idempotency returns `replayed=true` with no duplicate events; forced mid-transaction failure leaves zero rows in any of the three tables; append-only triggers reject UPDATE/DELETE; rollback creates a forward revision with `rollback_of` set; authority-violation error path; route-registry CI check fires on an unregistered test route.
**Exit:** high-impact configuration cannot partially persist; revisions/events are authoritative and append-only; stale writes cannot overwrite; **validation is explicitly L0-only at this gate (D-014)**.
**Report:** `variant_layer_phase_02_config_core_report`.

## Phase 3 — Resolver, Legacy Bridge, Cutover, and Invalidation

**Depends on:** P2. **Part I refs:** §5, §9.3–9.4, §10, §13, §22.2–22.3.
**Work:**
- Resolver v1 with L1 activation (relationship envelope = `legacy_open` permit-all ⇒ behavior-neutral), `activeClamps[]` plumbing, effective-hash computation.
- Pure `builder_config` → canonical translation shim.
- Compiler switched to read canonical (or translated-canonical) exclusively.
- **Cutover:** rewrite the existing admin-config PATCH handler to call Config Core (design changes → `instant`, behaviorOverrides → `transactional`); `dryRun` maps to resolver preview. This is Config Core's first live consumer (D-003).
- **Eager backfill** of all Verses per §22.2 with §22.3 parity verification; flip `config_authority='canonical'` per Verse on parity pass; freeze `builder_config`.
- Nightly drift job; CI direct-write ban staged for the sunset milestone.
- Supabase Realtime invalidation channel + client refetch behavior (§13.2.1).
- Polling worker with durable cursor (§13.2.2); `member.notice` and `purge.*` event types defined (consumers later).
- Resolver golden-test harness seeded with all live-Verse input sets.
**Tests:** deterministic resolution + golden snapshots; translated-legacy equivalence per parity field list; explicit rejection reasons; clamp visibility; Realtime event → refetch round-trip; poller cursor idempotency under replay; no private content in any invalidation payload; PATCH-cutover regression (existing Command Panel design controls still work end-to-end, now revisioned).
**Exit:** one logical configuration path for all Verses; every Verse `canonical`; the only live writer goes through Config Core; open clients detect staleness; no consumer merges sources; drift job green.
**Report:** `variant_layer_phase_03_resolver_cutover_report`.

## Phase 4A — Channel Hub Canonical Polish and Shape Contract

**Depends on:** P3. **Part I refs:** §3, §4, §7.3, §16.4.
**Work:**
- Current-state truth audit; provisional slots/invariants.
- Time-boxed canonical polish (written polish scope in the brief per §16.4): responsive, empty, setup, resource, moderation surfaces.
- **Fix the two known auth gaps (D-005):** `markChannelRead` membership + read-policy verification; delete-pin ownership/manager scoping; contract tests for both.
- Freeze executable Shape Contract v1 (including `resourceSlots`, `participationEnvelope`, `canonicalDispositions`, `mutationEnvelope`); registry-load validation.
- Contract-schema validation tests (structure-level; generated tests that need the layout engine activate in Phase 6).
**Explicit non-goals (D-001):** no adapter registration, no Layout Profile registration, no compiler disposition rejection — Phase 6 owns the machinery.
**Exit:** polished canonical Channel Hub with zero permission/routing regression; frozen loadable contract; auth gaps fixed with tests; provisional slot inventory published for Phase 5/6.
**Report:** `variant_layer_phase_04a_channel_hub_report`.

## Phase 4B — Reader Canonical Polish and Shape Contract

**Depends on:** P3 (parallel-safe with P4A). Same structure as 4A for Reader: truth audit; time-boxed polish of archive/reading/reference/author surfaces; contract freeze with works/reading/topics/author/references as machine-required slots; structure-level tests. Same D-001 non-goals.
**Exit:** polished canonical Reader; frozen contract; owner-to-audience semantics captured in the participation envelope.
**Report:** `variant_layer_phase_04b_reader_report`.

## Phase 5 — Pilot Runtime Model and Action Registry

**Depends on:** P4A + P4B. **Part I refs:** §14, §3.4 step 5b.
**Work:** Runtime Model providers for both pilots (query ownership/cache, server data, semantic state, URL reflection, composer-draft preservation); slot rendering interface; per-Verse action registry; **remove pilot window-event bridges**; presentation-state reset policy; per-recipe rollout fallback to the old block. Post-extraction contract amendment window (v1.x, decision-logged) if extraction exposes a mis-classed invariant.
**Parity definition (pinned):** old vs new runtime serve identical data sets, identical routes/surfaces, identical action inventory; canonical visual snapshot parity at all three breakpoints.
**Tests:** no duplicate fetching; semantic state + drafts survive recomposition; actions fire exactly once (including under double-mount preview simulation); parity suite; fallback flag round-trip.
**Exit:** pilot data/actions independent of any single mounted layout component; layout switching implementable without data loss; zero window-event bridges remain in pilot code paths.
**Report:** `variant_layer_phase_05_runtime_model_report`.

## Phase 6 — Layout Engine, Registration, and Preview Foundation

**Depends on:** P5. **Part I refs:** §4.4, §15, §3.2, §3.5.
**Work:**
- Layout Profile code registry + schema; status lifecycle; `baseProfileKey` cycle/depth validation.
- Disposition inheritance resolver per §4.4 (pinned precedence).
- Shared grammar primitives (§15.3).
- Compiler validation against Shape Contracts (all §3.2 checks live).
- **Adapter registration + bidirectional completeness tests for both pilots** (absorbed from old 4A/4B per D-001).
- **Canonical Layout Profile registration for both pilots** against the Phase 1 reserved identifiers.
- Full generated-test activation (§3.5) for pilots.
- Ephemeral viewer-scoped preview (§15.4); impact-report generation (§12.3); shelving/load policies; certified-apply path through Config Core (`previewed` class).
**Tests:** missing required slot fails compile; required-slot shelving fails; per-breakpoint resolution; inheritance/override correctness incl. baseProfile chains and cycle rejection; setup auto-unshelve; privacy-safe preview (member-only content never rendered for a viewer lacking access, never cached shared); decertified/draft profile blocked at apply; apply produces revision + event + Realtime invalidation.
**Exit:** candidate profiles previewable without writes; only certified profiles appliable; every apply flows through the canonical revision path; pilots' generated contract suites green.
**Report:** `variant_layer_phase_06_layout_engine_report`.

## Phase 7 — Pilot Layout Families and Minimal Switcher

**Depends on:** P6. **Part I refs:** §15, §16.3, D-006.
**Work:** Claude Design master briefs per §16.3 → Channel Hub alternatives A/B and Reader alternatives A/B (desktop/tablet/phone, role views, empty/normal/dense states, reuse plan) → implementation through slot adapters → certification. **Minimal owner layout switcher** in the Command Panel (list certified profiles → preview → impact → apply → history revert) as the thin slice Phase 9 will complete.
**Tests:** all pilot contract/certification suites; state-taxonomy suite across every switch permutation (canonical↔A↔B); accessibility (contrast/focus/reduced-motion/keyboard); Resource + report reachability in every profile at every breakpoint; Command Panel action continuity during preview and post-apply; responsive browser proof; forward rollback of a layout apply.
**Exit:** both pilots have canonical + 2 **certified** alternatives; an owner can preview/apply/revert through real UI; no recipe-identity loss; no authority or Resource-access change across any profile.
**Report:** `variant_layer_phase_07_pilot_layouts_report`.

## Phase 8 — Capability Enforcement and Participation Policy

**Depends on:** P7. **Part I refs:** §5.1, §6, §7, §23.3.
**Work:** participation-policy schema + the four real relationship-contract envelopes as code; canonical capability resolver projecting existing role aliases; middleware swap from owner-only map to resolver output; full route-registry coverage (every verse-scoped route declared); L2 envelope rejection active for pilot recipes; `verse.config.policy.approve` owner-only guard; exhaustive security matrix (relationship × participation × role × capability); role-aware effective capabilities in resolver output consumed by UI.
**Exit:** pilot configuration routes enforce backend capabilities; UI and backend capability results match; L2 active for pilots; the exhaustive matrix passes; no route un-declared.
**Report:** `variant_layer_phase_08_capability_policy_report`.

## Phase 9 — Adaptive Command Panel v2, Notices, and Minimal Purge

**Depends on:** P8. **Part I refs:** §13.3–13.4, §19, D-009.
**Work:** generic control manifest provider from contract `controls`; full Layout & Appearance sections (superseding the Phase 7 minimal switcher); Participation section; Resources/Moderation sections preserved via existing providers; History & rollback with side-effect-class display; active-clamp and availability-reason surfaces; role views; **member notices viewing surface**; **minimal purge implementation** (discovery/search cache removal + share-preview invalidation) with the visibility control shipped through it and the private→public confirmation summary.
**Tests:** every rendered control maps to a backed mutation class and capability (no UI-only authority); unavailable states show reasons; notices delivered end-to-end to a member client; purge staging test (public→restricted Verse disappears from discovery surfaces; share preview invalidated; `purge.completed` audit present); rollback flows understandable (usability pass).
**Exit:** pilot owners manage all backed Variant controls; moderator/admin/member views truthful; notices and purge operational; visibility control live through the pipeline.
**Report:** `variant_layer_phase_09_command_panel_report`.

## Phase 10 — Slim Variant Preset and Creator v2

**Depends on:** P9. **Part I refs:** §8, §18.
**Work:** slim preset code registry for pilot recipes; Creator v2 flow per §18 with real relationship-contract choice; preset compatibility narrowing; layout/design preview inside Creator; participation review; locked/mutable contract summary; removal/wiring of every no-op Creator control; atomic ID-first creation through Config Core; origin provenance stamping.
**Tests:** created Verse's canonical config matches Creator selections exactly; re-entry matches preview; every displayed control has runtime effect (no-op sweep); creation is atomic (forced-failure test leaves nothing); revision 1 recorded with correct class; provenance display correct after a post-creation customization.
**Exit:** new pilot Verses are born through the real Variant system; zero decorative controls; creation atomic and revisioned.
**Report:** `variant_layer_phase_10_creator_preset_report`.

## Phase 11 — Pilot End-to-End Certification and Production Release

**Depends on:** P10. **This is the release gate (D-004).**
**Work:** full-journey certification on staging — fresh owner creation → member join/use → role views → layout switching under load → design/participation changes → stale-client race → rollback of each side-effect class → member notices → Resource access → predefined-Verse and Rora Main regression → legacy re-entry. Then the **go-live decision**: enable pilot rollout flags in production, monitor for a defined window, record the decision in the log.
**Exit:** every load-bearing claim proven on Channel Hub and Reader; no unresolved P0/P1; **pilots live to real users**; remaining-recipe loop template approved from the pilot experience.
**Report:** `variant_layer_phase_11_release_report`.

## Phase 12 — Remaining Recipe Rollout (12A–12E, two gates each)

**Depends on:** P11. Order: **12A Discovery Loop · 12B Showcase Wall · 12C Collection Atlas · 12D Open Hours · 12E Hearth** (D/E may swap). Runs against the live product.

**Gate i — Variant-compatible:** truth audit → provisional contract → time-boxed polish (§16.4, scope written in the brief) → contract freeze (incl. `resourceSlots` per D-008) → Runtime Model extraction + bridge removal → adapter registration + generated tests → canonical profile registration → Command Panel/Creator compatibility → parity + regression certification.
**Gate ii — Variant-expressive:** Claude Design alternative (family-aware brief) → implementation through adapters → full certification. Deferrable per recipe only by decision-log entry (D-007).

**Per-gate exit:** gate i — recipe fully Variant-compatible, zero window bridges, generated suites green, live enablement flag on; gate ii — canonical + ≥1 certified alternative live.
**Reports:** `variant_layer_phase_12<x>_<recipe>_i_report` / `_ii_report`.
**Phase-12 exit:** all seven recipes Variant-enabled; every recipe canonical + ≥1 alternative (or logged deferral); no monolithic recipe incompatible with the architecture.

## Phase 13 — Design Profile Hardening

**Depends on:** P12 (may start after 12A). **Work:** semantic token validation; contrast/focus/reduced-motion enforcement across all certified layouts; remove remaining no-ops; recipe-CSS hardcoding audit; safe palette/typography/density coverage; design reset + history. **Exit:** every advertised visual control works across certified layouts; accessibility constraints cannot be bypassed by any owner value.
**Report:** `variant_layer_phase_13_design_hardening_report`.

## Phase 14 — Resource Slot and Provenance Audit (D-008)

**Depends on:** P12. **This is an audit/certification pass, not a build pass** — slot construction was owned by 12x-i. **Work:** cross-recipe reachability sweep (access/report reachable in every certified profile × breakpoint); headless-primitive dedupe audit; recipe-owned shelf integrity check; storage accounting live; immutable-provenance foundation if E1 is approved next. **Exit:** no layout can bypass Resource permissions; Resources survive shelving/recomposition everywhere; all seven recipes' placement semantics formally certified.
**Report:** `variant_layer_phase_14_resource_audit_report`.

## Phase 15 — Rora Support Truth Pass

**Depends on:** P11 (independent of 12–14; schedule opportunistically). **Work:** catalog prune/merge (search+recommendation+federation → one discovery service; telemetry/scale/analytics overlap resolved); fix incorrect backing-file claims; operational-catalog vs roadmap separation; surface existing `moderation.roraAssist`; real consent booleans only where backed; lightweight runtime support-summary endpoint; audited purpose-binding for support reads; mandatory-safety explanation. **Never** describe v1 as credential-enforced least privilege. **Exit:** no catalog entry falsely claims implementation; owners understand real mandatory/optional support; no invisible support role exists.
**Report:** `variant_layer_phase_15_support_truth_report`.

## Phase 16 — Program Close Certification

**Depends on:** P12–P15. **Required proof:** all seven executable contracts · canonical + alternative profiles (or logged deferrals) · Creator birth flow · Command Panel evolution flow · atomic revisions/CAS/events · write rejection + active clamps · backend capability enforcement · state taxonomy · Resource safety · legacy compatibility · accessibility/responsive · member notices + purge · predefined/Main regression · production telemetry from the live pilots since Phase 11.
**Verdict issued only when every proof passes:**

```text
VARIANT LAYER: CERTIFIED
```

**Report:** `variant_layer_phase_16_final_certification_report`.

---

# Part III — Post-Program Systems (demand-gated)

- **E1 — User Pack Exchange v1.** Gate: ≥2 unrelated real owners want to share. Slice: immutable `user_pack` snapshot · publisher = source Verse + owner · rights enum + note · one-shot offer token or open pack · existing preview/import machinery · `verse.library` placement only · immutable provenance table · import-run-level takedown via existing per-resource moderation. Everything else (relationships, subscriptions, remote refs, marketplace) stays deferred.
- **S1 — Durable Support Attachments.** Built only when a real optional service needs lifecycle state; broker v2 (credential/RLS isolation) belongs here.
- **M1 — Observed Scale Intelligence.** Metrics → explainable recommendation → owner approval → enforcement → entitlements.
- **L1 — Layout Catalog Expansion.** Toward canonical + 5 per recipe, by product value and demand.
- **X1 — Advanced Exchange.** Only after E1 prerequisites exist in production.

---

# Part IV — Risk Register

| Risk | Control |
|---|---|
| Abstraction weight stalls delivery | Release gate at P11; two-gate 12x; polish time-box; D-007 deferability |
| Executor hard-blocks on inverted dependencies | D-001 re-slice; Part II dependency graph; Rule 0.4.1 |
| Split-brain config during transition | D-003 single-writer + `config_authority`; P3 cutover; drift job |
| Resolver unbuildable without relationship input | D-002 `legacy_open` backfill in P3 |
| Contract rots into prose | §3.2 enforcement points; generated tests; registry-load validation |
| Stored vs effective permission divergence | Reject-at-write; `activeClamps[]`; §19.3 reasons |
| Partial-failure config corruption | Single RPC; forced-failure tests; append-only triggers |
| Layout refactor regresses recipes | Pilot-first; parity definition; per-recipe fallback flags |
| Commands double-fire in preview | Action registry; double-mount tests |
| Rollback lies about side effects | Forward revisions; side-effect classes in impact report |
| Auth gaps survive into expansion | D-005 fixes in 4A; route registry from P2; exhaustive matrix in P8 |
| Honesty-gating regresses visibility control | D-009 minimal purge in P9 |
| Member rights change invisibly | Notice events (P3) + viewing surface (P9) |
| Provenance forgeable | Immutable table before E1 ships |
| Preview leaks private data | Viewer-scoped, uncached preview; P6 tests |
| Program stays pre-user | D-004: production release at P11 GREEN |
| Process overhead consumes solo capacity | §0.5 report caps; ≤10% rule |

---

# Final Thesis

Configuration gets one trustworthy, transactional source of truth first. Recipe identity becomes executable law second. Safe visual mutation is proven on two opposite recipe types third — and **ships to real users at that moment**, not at the end. The remaining recipes then move through a repeatable, twice-gated loop against a live product, and every owner-facing control that exists is one Rora can truthfully enforce.

> Every Self-Verse is born coherent, can become deeply personal, can evolve safely, remains understandable to its owner, preserves the identity of its recipe, and exposes only controls that Rora can truthfully enforce.