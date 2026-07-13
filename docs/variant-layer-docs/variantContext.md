# Rora Variant Layer — Persistent Executor Context

## 1. Purpose of this document

This file is the persistent orientation packet for the complete Variant Layer implementation program.

Every phase is expected to begin in a fresh agent conversation so that implementation work has a clean context window. Before executing any phase, the assigned agent must use this document to understand:

- what Rora is building;
- why the Variant Layer exists;
- how archetypes, recipes, modes, variants, Resources, permissions, and Rora Support relate;
- which decisions are already frozen;
- what authority the executor does and does not possess;
- how to consume previous phase reports;
- how to report findings and deviations back to the implementation captain.

This is an orientation document, not a phase execution brief. It does not authorize edits by itself. The current phase brief defines the executor's actual scope, permitted writes, required tests, and exit conditions.

This file is captain-maintained. A phase executor must not edit it unless the current brief explicitly assigns a context correction. New phase knowledge normally belongs in the phase report; only captain-approved, program-wide truths should be folded back into this document.

The directory containing this file is referred to below as `VARIANT_PROGRAM_DIR`.

---

## 2. Mandatory reading order for every phase

Before investigation or implementation, read the following in order:

1. `VARIANT_PROGRAM_DIR/variantContext.md` — this document.
2. `docs/blueprint.md` — the governing Variant Layer architecture.
3. The current phase execution brief at the path supplied by the implementation captain.
4. The Variant Layer recon packet: the single file currently inside `docs/self-verse-variant-layer/`.
5. The Resource and Rora Support recon packet: the single file currently inside `docs/self-verse-resource-support/` when the current phase touches Resources, events, support, moderation, analytics, scale, consent, inter-Verse communication, or their shared infrastructure.
6. `DECISIONS.md`, or the blueprint-designated decision log, for decisions added after architecture freeze.
7. Previous phase reports according to the report-ingestion protocol below.
8. The live repository, database definitions, tests, and current runtime paths relevant to the phase.

Do not guess the filenames inside the two recon directories. Discover the single file in each directory from the live repository.

The repository must always be re-inspected. Earlier reports describe the state observed during earlier phases; they are not a substitute for fresh system truth.

### Report-ingestion protocol

For every phase after Phase 1:

- Read the immediately preceding phase report in full.
- Read the reports of every direct dependency listed by the blueprint in full.
- Read the executive summary, deviations, unresolved findings, decisions, migration state, rollout state, and follow-up obligations of all other earlier reports.
- Read any additional earlier report in full when the present phase touches the same tables, services, routes, contracts, recipes, layouts, permissions, events, Resources, or support systems.
- Treat a previous report's unresolved item as active until a later report or decision-log entry explicitly closes it.
- Never treat a previous executor's proposal as an approved architectural decision unless the implementation captain or decision log approved it.

If report volume becomes large, relevance may determine which old reports are read in full, but no executor may skip the chain of summaries, deviations, unresolved items, and decisions.

---

## 3. Authority and conflict order

Use this precedence when sources disagree:

1. Explicit instructions in the current conversation from the implementation captain, provided they do not contradict the frozen blueprint.
2. `docs/blueprint.md` and approved entries in the governing decision log.
3. The current phase execution brief.
4. Current repository and database truth for implementation facts.
5. Accepted previous phase reports.
6. The two original recon packets.
7. This orientation document.
8. Older architecture drafts, informal notes, and assumptions.

This order separates architectural authority from implementation truth:

- The blueprint decides what the system is intended to become.
- The repository reveals what currently exists and what an implementation must safely handle.
- A report records what an executor observed and changed; it cannot rewrite the blueprint.

If the current repository makes a blueprint requirement impossible or unsafe, do not silently reinterpret the requirement. Stop the affected work, preserve completed safe work, and report the contradiction with evidence and options.

If the current phase brief contradicts the blueprint, stop and report the contradiction before implementing the conflicting portion.

---

## 4. Product vision

Rora's Self-Verse system allows people to create distinct digital spaces called Verses. A Verse is not meant to be an arbitrary pile of blocks. Earlier free-form construction attempts could produce incoherent or unusable spaces because the system did not have internal intelligence capable of supervising composition as it happened.

Rora therefore uses a controlled hierarchy:

- **Archetype:** defines the broad family of experience and the general things Verses in that family can do.
- **Recipe:** gives a Verse a coherent shape at birth. It defines the stable identity, required capabilities, semantic surfaces, boundaries, and invariants shared by every Verse born from that recipe.
- **Mode:** describes the Verse's scale or operating size. It influences capacity, service allocation, limits, and eventually commercial packaging. Mode is important, but it is not another visual tier in the archetype → recipe → variant hierarchy.
- **Variant Layer:** completes and evolves the recipe shape according to the owner's needs. It controls only freedoms that the recipe contract permits: layout, design expression, relationship model, participation policy, and other mutable configuration.

The recipe and Variant Layer are deeply connected:

- The recipe defines what must remain true.
- The Variant Layer defines how far the Verse may meaningfully change while remaining that recipe.
- Config Core decides whether a requested mutation is legal, coherent, authorized, and safe.
- The Creator chooses the Verse's allowed birth configuration.
- The Command Panel evolves mutable configuration after birth.

The intended result is that two Verses from the same recipe can look, feel, and operate very differently while still sharing a recognizable, valid recipe shape.

---

## 5. Core conceptual boundaries

### 5.1 Recipe Shape Contract

A recipe contract is the executable boundary around a recipe. It describes the recipe identity and the semantic structure every valid expression must preserve, including required slots, optional slots, resource slots, participation limits, allowed mutations, canonical dispositions, controls, and invariants.

The contract is not merely documentation. Once its enforcement layer becomes active, invalid layouts and mutations must be rejected by machines.

A recipe contract must preserve behavior and identity without freezing the current component tree or accidental visual details. Canonical polish and runtime extraction are therefore part of discovering the true shape.

### 5.2 Variant configuration

Variant configuration is the owner's mutable intent. It includes supported choices such as:

- certified layout profile;
- design profile and bounded instance tokens;
- relationship contract;
- participation policy;
- recipe-approved behavior overrides;
- mode or scale-related choices where the product supports them;
- supported Resource and moderation configuration.

Stored intent is not automatically effective runtime state. The resolver combines canonical configuration with recipe contracts, certified registries, policy, entitlements, safety clamps, and runtime availability to calculate the effective configuration.

### 5.3 Config Core

The Variant Layer is the overall product and architecture layer. Config Core is the transactional law and mutation system inside it.

Config Core is responsible for:

- canonical configuration storage;
- schema and contract validation;
- authorization and capability enforcement;
- optimistic concurrency and compare-and-swap behavior;
- idempotency;
- impact previews;
- immutable revision history;
- forward rollback;
- event emission;
- active clamps and explicit rejection reasons;
- atomic application of accepted changes.

No UI is allowed to create authority that the backend does not enforce.

### 5.4 Layout

A layout controls visual arrangement and presentation composition only. It must never change:

- recipe identity;
- semantic data ownership;
- business logic;
- permissions or relationship policy;
- the action inventory;
- Resource authority;
- routes or protected access semantics.

Every layout for a recipe consumes the same Runtime Model and semantic slot contract. A layout may place slots differently, adapt them at breakpoints, or represent secondary content through a drawer, overlay, tab, shelf, or other certified disposition.

If a layout does not have permanent visible space for an optional surface, it must use a contract-approved disposition. Shelving or archiving must be disclosed in preview and impact information. Required or safety-critical surfaces may not be hidden merely to make a design fit.

Alternative layouts should be designed as a family. Reusability must be planned before implementation so that shared grammar primitives and headless behavior can be reused cleanly. Reuse must not retroactively distort the existing canonical design or make all layouts look alike. Components are shared where their semantics and design genuinely align; a false abstraction is worse than intentional duplication.

### 5.5 Design expression

Design controls may include supported palette, accent, surface, density, typography, navigation style, bounded Verse-specific tokens, icons, and eventually motion profiles.

Design freedom remains constrained by accessibility, protected contrast, focus visibility, reduced-motion expectations, semantic token validation, and the recipe's visual identity. A control must not be advertised until it has a real runtime effect across the certified layouts where it claims support.

### 5.6 Relationship model, participation policy, and capabilities

These are separate concepts:

- The **relationship contract** states what kind of relationship the Verse has with its audience: primarily owner-to-observer, owner-provided usable space, managed collaboration, shared control, or another approved model.
- The **participation policy** configures what forms of admission, reading, contribution, publication, invitation, moderation assistance, and related participation are enabled inside the relationship contract's envelope.
- **Capabilities** answer what the current actor is actually allowed to do, based on relationship, policy, role, recipe, and backend enforcement.

Roles such as owner, administrator, moderator, member, and observer are understandable product labels. Backend authorization must resolve them into explicit capabilities. UI visibility is an explanation of authority, never the source of authority.

Existing Verses initially use the permissive `legacy_open` relationship contract during migration so the new resolver does not unexpectedly clamp established behavior. The four real relationship envelopes become authoritative only in the phase assigned by the blueprint.

### 5.7 Mode

Mode concerns the operating size and service commitment of the Verse. It can influence limits, resource allocation, traffic handling, scale recommendations, and future revenue packaging. It must not be used as an accidental substitute for recipe identity, relationship model, permissions, or layout.

### 5.8 Resources and inter-Verse communication

The Resource system is intended to become the safe intercommunication language between Verses from different archetypes and recipes. Packs and Resources can allow wildly different Verse families to exchange, reference, present, or collaborate around typed data without forcing them to share internal component structures.

This does not mean unrestricted cross-Verse access. Communication must remain typed, permission-aware, provenance-aware, privacy-aware, auditable, and compatible with each recipe's declared Resource slots and actions.

The current Variant Layer program prepares and certifies semantic Resource placement, reachability, shelving survival, permission safety, storage accounting, and provenance foundations. It does not silently pull an unapproved full marketplace or universal federation system into MVP scope.

### 5.9 Rora Support

Rora Support is the platform-level system that may observe or assist Self-Verses with moderation, analytics, diagnostics, scale opportunities, discovery, and operational support.

The long-term vision is a quiet parent support layer that can meaningfully help a Verse when the owner permits it, while retaining clearly explained mandatory platform-safety responsibilities.

The implementation must describe only capabilities that are genuinely backed. Optional consent, mandatory safety processing, purpose binding, access visibility, moderation assistance, analytics, and scale recommendations must not be blurred together. No invisible human-like support role may be invented, and the MVP must not be described as credential-enforced least privilege if that is not system truth.

---

## 6. Frozen architectural principles

The blueprint contains the complete requirements. The following principles are repeated because every executor must retain them while working:

1. **Self-Verse scope:** Config Core and Variant configuration apply to Self-Verses. Predefined Verses and Rora Main are protected regression surfaces, not additional Config Core tenants unless a later approved decision explicitly changes that scope.
2. **One canonical mutation path:** accepted configuration changes flow through Config Core and produce canonical revisions and events.
3. **One writer per Verse:** a Verse's configuration authority is legacy or canonical, never concurrently writable by both.
4. **Stored intent and effective state are distinct:** clamps, availability, contract enforcement, and entitlements may alter effective results without secretly rewriting the owner's stored intent.
5. **Append-only history:** revisions and events are immutable. Rollback creates a new forward revision rather than rewriting history.
6. **Atomicity:** a high-impact mutation must fully persist or leave no partial configuration, revision, or event state.
7. **Stale-write protection:** older clients cannot silently overwrite newer revisions.
8. **Idempotency:** retries return the existing result and do not duplicate revisions or events.
9. **Backend authority:** every Verse-scoped route declares its access classification or capability. Frontend hiding is never sufficient enforcement.
10. **Layered validation:** enforcement activates only when its prerequisites exist: schema first, then resolver/relationship behavior, then recipe contracts, then complete capability enforcement.
11. **Certified layouts only:** draft or decertified profiles may not be applied as live owner configuration.
12. **Preview is non-persistent:** layout and configuration preview must not mutate the Verse.
13. **Layout neutrality:** changing layout cannot change permissions, Resources, routes, action inventory, recipe identity, or underlying data.
14. **State survival:** semantic state, drafts, and appropriate URL state survive recomposition; presentation-only state may reset according to an explicit policy.
15. **No decorative controls:** Creator and Command Panel controls must have a real backed effect or be removed/marked unavailable with a reason.
16. **Truthful availability:** unsupported, pinned, clamped, unavailable, or approval-dependent states must be visible and explained.
17. **Legacy safety:** migration must preserve semantic behavior, provide a defined fallback lane, and avoid guessing when identity is uncertain.
18. **Recipe-first polish:** the canonical recipe experience is polished and its true invariants discovered before alternative layouts are designed.
19. **Family-aware reuse:** layout primitives are designed with the family in mind, but reuse never overrides design integrity.
20. **Resources remain reachable:** no certified layout or breakpoint may bypass Resource permission checks or make required access/report actions unreachable.
21. **Architectural changes remain captain-owned:** executors surface cracks and options; they do not silently repair the architecture.

---

## 7. Baseline system truth and freshness warning

The original recon found a live system with existing Self-Verses, seven recipe identities, legacy `builder_config` behavior, uses of the word `variant` that predate the new Variant Layer, monolithic recipe surfaces, existing Command Panel and Creator behavior, window-event bridges, incomplete permission enforcement, and partially implemented Resource and support concepts.

Some baseline counts in the blueprint and recon packets—such as the number of Self-Verses or identity-less rows—are snapshots, not eternal constants. Every executor must verify current counts and current code paths before relying on them.

The seven-recipe catalog and compiler identity must be treated as an integrity boundary. Do not create new recipe identities, aliases, layouts, fields, or migration rules merely to make an inconsistency disappear.

The existing `builder_config` path remains a migration concern until its blueprint-assigned sunset. Do not physically remove or opportunistically rewrite it ahead of the assigned phase. Its readers and writers must be handled according to the accepted Phase 1 inventory and later cutover reports.

The legacy word `variant`, DOM `data-variant` attributes, and origin/provenance terminology are not automatically references to the new Variant Layer. Use the accepted terminology and translation decisions from Phase 1.

---

## 8. Program sequence and intended outcome

### Phase 0 — Final Architecture Freeze

Establishes the blueprint and decision log as the one governing architecture. No product implementation occurs. This gate is complete only when contradictions, dependencies, terminology, and release boundaries are resolved.

### Phase 1 — Compatibility, Legacy, and Terminology

Read-only truth and classification phase. It classifies Self-Verses, verifies recipe identities, resolves or safely pins identity-less rows, freezes terminology, inventories every `builder_config` reader and writer, prepares legacy provenance and relationship backfill rules, reserves canonical layout identifiers, and defines rollout/fallback requirements. It produces evidence and dry-run conclusions, not production writes.

### Phase 2 — Canonical Configuration Database Core

Builds the transactional storage and mutation foundation: canonical configuration, append-only revisions and events, rollback, compare-and-swap, idempotency, rate backstops, owner-only Config Core routes, and structural validation. It does not yet build the resolver, layouts, Creator, or full Command Panel.

### Phase 3 — Resolver, Legacy Bridge, Cutover, and Invalidation

Creates one logical configuration path. It adds deterministic effective configuration, legacy translation, the first real Config Core consumer, eager canonical materialization with parity proof, single-writer cutover, drift detection, realtime invalidation, durable event consumption, and the migration fallback lane.

### Phase 4A — Channel Hub Canonical Polish and Shape Contract

Polishes Channel Hub under an explicitly time-boxed scope, fixes its known authorization gaps, discovers its true semantic slots and invariants, and freezes an executable Shape Contract. It does not build layout-engine machinery.

### Phase 4B — Reader Canonical Polish and Shape Contract

Performs the equivalent truth, polish, and contract work for Reader. Channel Hub and Reader are the two pilot recipes that prove the architecture before it is repeated across the other five.

### Phase 5 — Pilot Runtime Model and Action Registry

Separates pilot data, queries, state, URLs, drafts, and actions from the mounted visual layout. Removes pilot window-event bridges and proves the extracted runtime remains behaviorally and visually equivalent to the canonical experience.

### Phase 6 — Layout Engine, Registration, and Preview Foundation

Builds the layout registry, profile lifecycle, inheritance rules, cycle checks, slot adapters, compiler enforcement, generated contract tests, safe preview, impact reporting, and certified application path. Registers the canonical pilot layouts.

### Phase 7 — Pilot Layout Families and Minimal Switcher

Designs and implements two alternative layouts for each pilot recipe using family-aware Claude Design briefs. Certifies desktop, tablet, phone, role, density, state, accessibility, Resource reachability, and switching behavior. Adds a minimal owner-facing preview/apply/revert interface.

### Phase 8 — Capability Enforcement and Participation Policy

Implements real relationship envelopes and participation schema, resolves roles into capabilities, makes backend middleware authoritative, completes the Verse route registry, activates pilot contract enforcement, and proves the exhaustive security matrix.

### Phase 9 — Adaptive Command Panel v2, Notices, and Minimal Purge

Builds the complete evolution interface for supported Variant controls. It includes layout, appearance, participation, Resources, moderation, history, rollback, role-aware views, active clamps, unavailable reasons, member notices, and the minimal privacy purge required for truthful visibility changes.

### Phase 10 — Slim Variant Preset and Creator v2

Builds the birth interface. New pilot Verses are created atomically with real recipe-compatible layout, design, relationship, participation, provenance, and locked-versus-mutable choices. Every displayed Creator control must affect runtime behavior.

### Phase 11 — Pilot End-to-End Certification and Production Release

Proves complete owner and member journeys, races, rollback classes, layout changes under load, permissions, Resources, notices, purge, legacy re-entry, and protected regression surfaces. Channel Hub and Reader reach real users on GREEN. This is the production release gate, not the end of the program.

### Phase 12A–12E — Remaining Recipe Rollout

Moves Discovery Loop, Showcase Wall, Collection Atlas, Open Hours, and Hearth through the proven loop. Each recipe has two gates:

- **Gate i — Variant-compatible:** truth audit, canonical polish, contract, Runtime Model, bridge removal, adapters, generated tests, canonical layout, Creator/Panel compatibility, parity, and safe live enablement.
- **Gate ii — Variant-expressive:** family-aware alternative layout design, implementation, certification, and release. Deferral requires an explicit captain-approved decision-log entry.

### Phase 13 — Design Profile Hardening

Audits and enforces semantic design tokens, accessibility, palette, typography, density, focus, contrast, reduced motion, reset, history, and the absence of advertised no-op controls across every certified layout.

### Phase 14 — Resource Slot and Provenance Audit

Certifies, rather than postpones, Resource correctness across all recipes and layouts. It verifies reachability, report/access actions, shelving survival, primitive deduplication, permission integrity, storage accounting, and approved provenance foundations.

### Phase 15 — Rora Support Truth Pass

Aligns support, moderation assistance, discovery, analytics, telemetry, scale, consent, purpose binding, and operational claims with real system capability. It separates implemented operations from roadmap concepts and prevents owners from being misled about Rora's access or assistance.

### Phase 16 — Program Close Certification

Runs the complete cross-system proof using live pilot telemetry and all seven recipes. The program closes only if every contract, layout, mutation guarantee, permission boundary, Resource guarantee, legacy path, accessibility requirement, notice, purge path, Creator flow, Command Panel flow, and protected regression surface passes.

---

## 9. Human, captain, design, and executor responsibilities

### Product owner

The product owner holds Rora's vision and experiential quality bar. Their direct judgment is especially important during:

- canonical recipe polish;
- locked-versus-mutable boundary review;
- Claude Design layout-family direction;
- Command Panel understandability;
- Creator birth choices;
- visual acceptance and final release decisions.

Do not replace product judgments with executor preference.

### Implementation captain

The implementation captain:

- converts the governing blueprint into one phase brief at a time;
- incorporates accepted findings from the latest report;
- assigns executor work and product-owner work;
- owns architectural interpretation and approved adaptations;
- audits every report;
- issues the binding GREEN, YELLOW, or RED phase verdict;
- decides whether the next phase may begin.

### Phase executor

The phase executor:

- reads the required context before acting;
- revalidates repository truth;
- executes only the current brief;
- makes ordinary implementation and bug-fix judgments within scope;
- preserves existing unrelated work;
- tests every required claim;
- records all changes, evidence, uncertainties, and deviations;
- stops where architectural authority is required.

The executor may recommend a verdict, but only the implementation captain issues the binding phase verdict.

### Claude Design

Claude Design is used for layout-family design only after canonical polish, recipe contract discovery, Runtime Model separation, and layout machinery make that work safe. It receives a master family strategy covering semantic invariants, reusable primitives, role views, breakpoints, density states, empty states, required surfaces, Resource reachability, and prohibited authority changes.

Design output is a candidate, not a certified Layout Profile. It must be implemented through the approved adapters and pass the full contract and certification suite.

---

## 10. Executor operating rules

1. Begin with a clean status inspection and identify pre-existing user changes. Do not overwrite or revert unrelated work.
2. Confirm the repository paths named in the brief still exist. Log moved or replaced paths.
3. Record the current baseline relevant to the phase before editing.
4. Keep work self-contained to the phase. Do not implement attractive future-phase features early.
5. Do not make architectural decisions. When the blueprint is insufficient, report the crack, its impact, evidence, and viable options.
6. Ordinary local logic decisions and necessary in-scope bug fixes are permitted. Log every deviation from the expected work, including beneficial or unavoidable deviations.
7. Do not change frozen terminology, recipe identity, field semantics, contract meaning, authority boundaries, phase ownership, or release gates without captain approval.
8. Do not add a second source of truth or a temporary writer unless the blueprint explicitly defines it.
9. Do not claim support based only on UI presence, type definitions, roadmap text, or catalog entries. Trace real reads, writes, enforcement, and runtime effects.
10. Do not infer permission safety from hidden controls. Test backend enforcement.
11. Do not infer layout safety from a successful render. Test slots, roles, actions, Resources, breakpoints, state survival, and accessibility.
12. Prefer explicit unsupported states and blocker reports over fake completeness.
13. Run the phase's specified tests plus proportional regression tests around touched systems.
14. Record exact commands and results. Distinguish tests that passed, failed, were skipped, or could not run.
15. Never call a phase GREEN merely because code compiles. Evaluate every exit criterion.
16. Leave the repository in a coherent state. If the phase is incomplete, ensure partial work is safely gated and explain how.
17. Do not begin the next phase. The captain audits the report first and issues the next brief only after the gate decision.

### Special rule for read-only phases

When a phase is marked read-only, do not modify product code, schema, migrations, data, documentation, generated files, or configuration. Read-only phases may inspect, query, compare, classify, reason, and perform non-persistent simulations or dry runs. Their report must distinguish observed facts from proposed future changes.

---

## 11. Deviation and blocker protocol

Use one of the following classifications for anything that differs from the brief:

- **Implementation deviation:** a local technical adjustment that preserves the architecture and phase outcome.
- **Repository-truth deviation:** the live system differs from the accepted recon or previous report.
- **Dependency deviation:** a required earlier capability is absent, incomplete, or incompatible.
- **Architectural question:** proceeding requires a decision about boundaries, authority, persistence, contracts, phase ownership, or product behavior.
- **Scope discovery:** necessary work is larger than the phase brief anticipated.
- **Regression risk:** the requested work threatens existing Self-Verses, predefined Verses, Rora Main, security, privacy, or data integrity.

For every deviation, record:

1. what was expected;
2. what was found;
3. concrete evidence and affected paths;
4. impact on current exit criteria and later phases;
5. what the executor did, if anything;
6. remaining options;
7. the executor's recommendation;
8. whether captain approval is required.

Stop the affected work immediately for unapproved architectural questions, destructive migrations without proven rollback, permission regressions, privacy exposure, recipe-identity ambiguity that could corrupt data, or any situation where continuing would create competing sources of truth.

---

## 12. Required phase report structure

Unless the current brief requires a stricter format, every report must use the following sections:

### A. Executive summary

- Phase and report identifier.
- Intended outcome.
- What was actually completed.
- Executor's recommended status: GREEN, YELLOW, or RED.
- One-paragraph explanation of that recommendation.

### B. Context consumed

- Blueprint version/path.
- Current phase brief path.
- Recon packets read.
- Previous reports read in full.
- Previous reports summary-scanned.
- Decision-log entries relied upon.

### C. Fresh system truth

- Relevant architecture and runtime paths discovered.
- Baseline counts or inventories.
- Differences from earlier reports.
- Assumptions verified or disproved.

### D. Work performed

- Files, schema objects, routes, services, contracts, profiles, or data paths touched.
- What changed and why.
- What intentionally did not change.

For a read-only phase, replace implementation changes with investigations, classifications, simulations, and proposed future change sets.

### E. Decisions and bounded implementation judgments

- Local logic decisions made within scope.
- Why each preserves the blueprint.
- Captain-approved decisions applied.
- No architectural proposal may be presented as already accepted.

### F. Deviations, cracks, and unresolved findings

- Use the deviation protocol from this document.
- State explicitly when there were no deviations.

### G. Validation evidence

- Commands executed.
- Tests passed.
- Tests failed.
- Tests skipped and why.
- Manual or browser evidence where required.
- Before/after parity evidence where required.

### H. Exit-criterion ledger

For every exit criterion in the phase brief:

- `PASS` — requirement proven;
- `PARTIAL` — implemented but incompletely proven or bounded by a known issue;
- `FAIL` — requirement not achieved;
- `BLOCKED` — cannot proceed without external or architectural action;
- `NOT APPLICABLE` — only when justified by the brief or captain.

Include evidence for each status.

### I. Migration, rollout, and fallback state

- Flags and default state.
- Data or schema migration status.
- Compatibility lane status.
- Rollback/fallback procedure and whether it was tested.
- Production exposure, if any.

### J. Security, privacy, and authority impact

- Routes or capabilities affected.
- Data visibility impact.
- Role behavior impact.
- Event payload or logging considerations.
- Proof that no UI-only authority was introduced.

### K. Obligations passed forward

- Work explicitly owned by later phases.
- Known constraints the next executor must preserve.
- Reports or paths the next phase must read in full.
- Temporary bridges, flags, shims, or monitoring still active.

### L. Repository state and handoff

- Concise working-tree summary.
- Pre-existing changes preserved.
- New files or migrations introduced.
- Exact report path.
- Whether it is safe for the captain to audit the phase as complete.

Reports should be concise enough to consume, but never omit evidence, deviations, failures, or forward obligations to save space.

If the repository has no stronger report convention, use the blueprint's phase `doc_key` as the report basename under `VARIANT_PROGRAM_DIR/reports/`.

---

## 13. Phase gate meanings

- **GREEN:** all exit criteria are proven; required tests pass; no unresolved P0/P1 blocker remains; compatibility and rollback expectations are satisfied; the next dependent phase may be briefed.
- **YELLOW:** useful scoped progress exists, but one or more requirements are partial, unproven, deferred, or dependent on an explicit decision. The next phase does not begin automatically.
- **RED:** a critical assumption failed, architecture would be violated, security/privacy/data integrity is at risk, or the phase outcome is materially absent.

An executor recommends one of these statuses. The implementation captain audits the evidence and issues the binding verdict.

---

## 14. What success looks like

At program close, Rora must support seven recipe families whose Verses have coherent shapes at birth and meaningful freedom afterward.

An owner should be able to create a Verse with understandable choices, then evolve its mutable layout, design, participation, supported behavior, Resources, and moderation settings from an adaptive Command Panel. Administrators and moderators should see only the controls their real backend capabilities allow. Members should experience the Verse according to its relationship and participation model. Layout changes should feel substantial without changing the Verse's identity, data, permissions, Resources, or purpose.

Every accepted change should be validated before application, recorded as an immutable revision, observable through events, safe under concurrency, explainable through impact information, and reversible through forward rollback where the side-effect class permits it.

Recipes provide coherence. Variants provide expression. Config Core provides law. Runtime Models preserve behavior. Layout Profiles provide composition. Relationship contracts and capabilities provide social authority. Resources provide the future language between Verses. Rora Support provides truthful, consent-aware platform assistance. The Creator governs birth; the Command Panel governs evolution.

That complete relationship—not any single screen or table—is the Variant Layer.

---

## 15. Start-of-phase acknowledgment

Before executing a phase, the agent should be able to state:

> I have read the persistent Variant Layer context, governing blueprint, current execution brief, required recon packets, decision log, and relevant previous reports. I understand that the blueprint governs architecture, the current repository governs implementation truth, the brief governs this phase's scope, and all architectural deviations must be reported rather than decided independently.

If the executor cannot truthfully make that statement, the phase has not started.