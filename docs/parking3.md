# BLUEPRINT — Translation Layer V2 (revision 2)

**Supersedes:** both prior V2 drafts.
**Executor:** Claude Code (Opus). Logic only.
**Parallel work:** the empty-state and first-run pass across all nine layouts is a **separate brief executed by a different agent** — see `empty_state_activation_brief.md`. File ownership boundaries in §0.3 are binding.
**Grounding:** `doc_key='translation_layer_v1_report'`, `doc_key='translation_layer_readiness_recon'`.
**Output report:** `doc_key='translation_layer_v2_report'`

---

## 0. Doctrine, scope, boundaries

### 0.1 Generation furnishes the room; the user brings the work

V1 generated published Works — model-authored essays published under the owner's real curator name. That is now prohibited.

| Generated | Never generated |
|---|---|
| Layout selection | Published Works, posts, or their bodies |
| Preset and presentation coordinates | Anything appearing publicly under the owner's authorship |
| Tagline, archive/wall/community description | Fabricated portfolio, exhibition or conversation content |
| Curator / artist / community identity **framing** | Images or media of any kind |
| Structural scaffolding (topics, series, channels) | |

Preserve this reasoning for future agents: **configuration is a choice the user cannot make well without understanding the platform — that is what the translation layer is for. Content is authorship, and authorship is the entire point of the recipe.**

Structural scaffolding is a boundary case and the rule is: **containers yes, contents no.** A generated Channel Hub may arrive with named channels; it must not arrive with messages in them. A generated Showcase may arrive with named series; it must not arrive with works hung in them. A generated Reader may arrive with topic scaffolding; it must not arrive with essays.

### 0.2 Scope

Six workstreams, strict order.

| # | Workstream | Why |
|---|---|---|
| A | Verse lifecycle authority (archive/discard) | D-7. Reroll crippled, failures litter permanently. Blocks everything. |
| B | Content-generation removal | Doctrine made real in code and tests. |
| C | Core generalization | Recipe-agnostic core + per-recipe adapters. The load-bearing refactor. |
| D | Showcase and Channel Hub adapters | All three creatable recipes behind one door. |
| E | Latency | 75s median is a product defect. Re-measure after B. |
| F | Certification and live captures | Closes V1's open items; produces the external asset. |

**Not in scope:** Command Panel V2, main shell, Admin, durable orchestrator, idempotency on Verse creation, plan provenance table, archived recipes (Discovery, Collection Atlas, Hearth, Open Hours stay archived from creation), **and all empty-state and first-run work** — that belongs to the parallel brief.

### 0.3 File ownership — binding

Another agent is working the empty-state brief concurrently in this repository.

**This executor owns:** `backend-logic/verseArch/translation/**`, `backend-logic/tests/translation*`, `backend-logic/scripts/*Translation*`, the new lifecycle authority files, `rora-frontend/src/pages/VerseGenerateFlow.jsx` and `verse-generate.css`.

**This executor must not modify:** any recipe layout root component, any recipe empty-state component or its parts, or any `verse-*.css` belonging to a recipe.

**Neither agent modifies:** contracts, the compiler, Config Core, Design Studio internals, Resource Core, or recipe runtime authorities.

Do not run state-changing git commands (including stash, checkout, restore, branch switch). If a file appears mid-edit, note it rather than treating it as repository truth.

### 0.4 Standing rules

Repository truth beats this document — report drift, do not adapt silently. No migrations, binds, seals, deploys, commits or pushes without explicit authorization. Model output is hostile input. The translation layer never touches the database directly.

---

## A. Verse lifecycle authority

**Problem.** No `DELETE /verses/:id`, no owner-facing archive. `verseModel.setVerseStatus` is reachable only from the ID-first creation finalizer. Every failed generation, reroll and abandoned experiment is permanent, removable only at database level. Verse 217 is orphaned now.

### A0 — Recon (read-only, gate)

Report before any code:

1. Exact `verses.status` value set; which values the platform treats as active, hidden or non-resolvable. Does a hiding status already exist?
2. Every read path filtering on status — slug resolution, My Verses, discovery, deep links, search, admin. Which honour a new terminal status; which leak.
3. What `setVerseStatus` does, its call sites, whether it is safe behind an owner-gated route.
4. Whether membership, subaccount, resource and content reads are status-aware, or whether archived content stays reachable by direct ID.
5. Whether a status change suffices or a migration is required. **If a migration is required, stop and report — do not write one.**

**Gate: do not proceed until reported and the migration question is answered.**

### A1 — Two operations

**Archive** — owner-initiated, reversible, preserves everything. Non-resolvable and non-listed; content, members, resources and config intact. Owner-restorable.

**Discard** — the generation-failure and reroll path. Same mechanism, flagged discarded-at-creation so it never appears in the owner's archived list as something they meant to keep. Never user-facing as a concept.

Both **soft**. No hard delete in V2.

### A2 — Authority

Owner-gated service function plus route, following the existing Verse authority pattern:

- Authenticated actor must be Verse owner; non-owner and unauthenticated fail closed.
- Already-terminal state is an idempotent no-op.
- Status change through the canonical writer, never directly.
- `verse_events` record consistent with existing shapes.
- Structured errors.
- **Predefined and pinned-legacy Verses rejected outright.** Confirm the guard.

### A3 — Read-path enforcement

Every path from A0 excludes archived and discarded Verses. A status column nobody filters on is not an archive. Cover: slug resolution, My Verses, discovery and listing surfaces, direct-ID fetch, all three recipe runtime entry points.

Archived Verse fetched by direct ID returns a clean not-found or archived state, **never** its content.

### A4 — Wire into the translation layer

- **Resolver failure:** any post-creation step failing discards the created Verse before returning. Keep `verseId` in the error payload.
- **Reroll:** discard prior Verse, then generate. Remove the cap of 3 and the UI copy explaining Verses cannot be deleted.
- **Owner archive/restore:** expose wherever Verse settings live today. Minimal entry point is fine — do not start Command Panel V2 here.

### A5 — Certification

- Owner archives → gone from every A0 read path; direct ID leaks nothing; restore returns it intact.
- Non-owner and unauthenticated rejected over HTTP.
- Predefined and pinned-legacy rejected.
- Forced resolver failure at each post-creation step → discarded, structured error, no orphan.
- Five consecutive rerolls → exactly one surviving Verse.
- **Clean up verse 217** and record it.

---

## B. Content-generation removal

### B1 — Schema

Remove `content.works[]` and `featured` entirely. Rescope `content` to:

- `tagline`
- `description`
- identity **framing** — display name plus a bio describing the space's purpose or remit, **not fabricated biography**. Prompt explicitly for framing.
- `scaffold[]` — recipe-appropriate container names and keys (topics / series / channels), **not materialized as content**.

The validator must **reject** a plan containing `works`, `posts`, `messages`, or any authored `body`, rather than ignoring it. A model emitting content is a prompt regression that should fail loudly.

### B2 — Resolver

Delete the Work publication and feature steps. Sequence becomes: create → presentation → identity framing → scaffold (where the recipe supports container creation) → return. Confirm removal does not disturb Design Studio apply idempotency or the profile writer.

### B3 — Draft-state investigation

Determine whether any recipe has an owner-only draft or unpublished state. **If it does**, seeding drafts — titles and scaffolding, owner-visible, never public, never authored bodies — is permissible and preferable; report the finding and cost. **If it does not**, configuration-only stands; do not build a draft system for this.

### B4 — Tests

Update every V1 assertion touching Works. Add: plans containing `works`/`posts`/`messages` rejected; authored `body` at any path rejected; no reachable publication call in the resolver. Re-run all V1 suites and report the delta honestly.

---

## C. Core generalization

**This is the load-bearing refactor and its success is measured by how little the third adapter costs relative to the second.** If Reader assumptions leak into the core, every adapter becomes a fight.

```
translation/
  ├─ core/       schema, validator, planner, provider, routes, resolver framework
  └─ recipes/
       ├─ reader/
       ├─ showcase/
       └─ channelHub/
```

Each adapter exposes a uniform interface: build its choice space from live catalogs and contract; declare its framing-plan shape and bounds; declare its ordered resolver steps against its own writers; declare its scaffold semantics.

**Core must contain zero recipe-specific identifiers, bounds, or step ordering.** Assert this — a test that greps core for recipe keys is crude and effective.

**Reader behaviour must not change.** Re-run all Reader suites unchanged as proof.

---

## D. Showcase and Channel Hub adapters

### D1 — Recon, per recipe

Mirror the V1 recon for each: minimum builder payload, layout registry and IDs, preset catalog, contract coordinates and hash, default binding on programmatic creation, supported writers for identity and containers. Confirm what a new instance gets at creation and what it does not.

**Showcase note:** no image generation, ever. A generated Showcase is a prepared gallery with artist framing and named series awaiting first hanging.

**Channel Hub note:** channels and rooms are containers and may be created. Messages, members and presence may not be fabricated. Verify whether channel creation has a supported programmatic writer or only a UI action — if only UI, report it as a gap rather than working around it.

### D2 — Adapters

Choice space from live catalogs and contract per recipe. Framing plan per recipe. Resolver steps through each recipe's own writers. Validator bounds pinned to each recipe's own metadata authority — **never copied from Reader's**. The V1 recon found per-coordinate font allowlists differ within a single recipe; assume they differ more across recipes.

### D3 — Creator

Recipe is now selected by the description, not by the user. Confirm the model can classify across all three recipes reliably — this is a harder classification than layout-within-Reader and deserves its own matrix. If cross-recipe classification proves unreliable, a single non-technical recipe hint in the form is an acceptable fallback; report before adding it.

Remove the "build one by hand instead" escape hatch only once all three adapters certify. Keep `VerseCreatorFlow.jsx` unmodified until then.

### D4 — Certification

Ten descriptions per recipe → thirty plans; recipe, layout and preset diversity reported. Three live Verses per recipe through the gate. **Adversarial matrix repeated per adapter** — injection resistance is per-adapter, not inherited. Confirm Reader unaffected throughout.

---

## E. Latency

**Target:** under 20s end to end, visible progress before 5s. Measure after B — the framing-only call should already be far cheaper.

1. **Instrument.** Per-call wall time, tokens, time-to-first-token, ten runs. Report the new baseline.
2. **Call A → fast model.** Classification against a closed menu, now across three recipes. Compare selection quality case by case against V1's ten; V1 was sensible in all ten and that is the bar.
3. **Call B → bake-off.** Now short framing copy. Five descriptions × at least three configurations; report wall time, length adherence, hand-graded quality. Pick on evidence, record reasoning.
4. **Parallelism.** Determine whether framing still depends on Call A's output. If not, run concurrently.
5. **Streaming.** Only if the above leave the flow above target. Report the assessment rather than building reflexively.

---

## F. Certification and live captures

1. **Live authenticated captures** — one genuinely live generated Verse per recipe, real session, real identity, at desktop, tablet and phone. V1's evidence used a mocked fixture showing fixture identity. **This is the external asset; treat it as the deliverable.** Coordinate timing with the empty-state agent so captures show finished first-run states.
2. **Non-owner and unauthenticated HTTP rejection** against the running server, for `/verses/generate` and the lifecycle routes.
3. **Ember Study** was selected 0/6 across ten descriptions. Construct a description that should select it; if still avoided, check whether its contract description is weaker than the other five. Report either way.
4. **Bound adherence** re-verified after E's model changes.

---

## Execution order

1. **A0** recon → report → migration decision
2. **A1–A5** lifecycle authority, including verse 217
3. **B1–B4** content removal
4. **C** core generalization — Reader suites unchanged as proof
5. **D1–D4** Showcase and Channel Hub adapters
6. **E** latency, measured after B
7. **F** certification and live captures

**A blocks everything. C must precede D.** E can interleave with D once B lands.

---

## Reporting

`doc_key='translation_layer_v2_report'`: files created and modified with reasons; A0 findings and migration decision; B3's draft-state finding; C's proof that core is recipe-agnostic and the cost delta between the second and third adapters; D's per-recipe matrices; E's baseline and bake-off with reasoning; F's live captures; every deferral restated; anything suggesting this blueprint is wrong.