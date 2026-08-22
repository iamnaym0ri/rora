# BRIEF — Sheet Elimination: Declarative Control Rendering

**Executor:** fresh session, Opus.
**Output report:** `doc_key='sheet_elimination_report'`
**Grounding, in the repository:** `doc_key='recursive_closure_report'`, `doc_key='hardening_pass_report'`, `doc_key='command_panel_phase_8_report'`, `doc_key='command_panel_phase_6_report'`, `doc_key='command_panel_phase_4_report'`, `doc_key='command_panel_phase_2_report'`, `doc_key='command_panel_phase_0_report'`, `doc_key='command_panel_phase_0a_report'`.
**Read the recursive closure report’s §E first.** It is the sheet inventory this phase eliminates, already costed.

**This brief has a hard gate (§4). Design the declaration, report it, and stop. The migration is bulk work against a settled contract; the contract is the phase.**

-----

## 0. Context

### 0.1 The product

Rora is a platform where people create self-contained social spaces called Verses, each instantiating a Recipe — Channel Hub (community and chat), Reader (publishing and archive), Showcase (visual gallery), plus four recipes retired from new creation whose instances still run.

The Command Panel is the operational surface inside a Verse. Ten phases rebuilt it, followed by a hardening pass and a recursive security closure.

### 0.2 The organizing principle, which this phase completes

> **The Command Panel does not know what Verse it is in. It ingests a contract, configures itself for that Verse, and provides a fixed set of platform defaults regardless of recipe or archetype.**

Phase 2 made this real for sections, rows and capabilities: it deleted the compiler’s `recipeKey === 'channel_hub'` branch, moved every recipe’s declaration into its own catalog entry, and proved the principle by adding a synthetic eighth recipe that produced a working panel with **zero panel file changes**. `commandPanelOperationsIsolation.mjs` greps panel and compiler source for recipe identifiers, comment-stripped, and finds none.

**Sheets are the last place the principle does not hold.** `actionSheetBlock.jsx` contains 32 hand-written components. `CreateChannelSheet` knows a channel has a name, a slug, a topic, a kind, a write policy, a read policy and a posting mode. That is recipe knowledge, in panel code, hand-authored per recipe — the exact thing every other surface stopped doing.

### 0.3 What the owner has decided

**Every sheet disappears.** All 32 except one. Their logic moves into the panel body under Recipe Controls, rendered by the panel in the panel’s own UI.

**The panel renders a form from a declaration.** It does not mount a component the recipe supplies. A component boundary would let recipe knowledge back in through a different door, and the point is that there is no door.

**Design Studio is the single exemption.** It keeps its own external surface. Its handoff is the strongest integration in the codebase — exact descriptor, owner and binding verification, dry run, canonical write, reload convergence — and it is not touched.

**The panel’s visual language does not change.** Forms render in the panel’s own style, inside the body, the way the six embedded sections already do.

### 0.4 What the prior phases give you

**Phase 0a** froze the surface as machine-readable data: **194 rows**, with per-row destination shape. `sheet` is **35 rows**. `intent-surface.json` holds 135 handler arms and the sheet registry.

**Phase 0** rebuilt execution. Every command returns a typed result — `completed`, `partially_applied`, `failed`, `unavailable`, `cancelled`, `accepted` — each with a machine reason and a user-facing message. Two fields matter here: `ownsOverlay` and `surfaced`.

**Phase 1** unified authorization. Twenty capabilities in a `verse.<domain>.<verb>` namespace, one shared authority proven identical client and server by 61,440 paired assertions.

**Phase 2** built the operations contract. Recipes declare countable entities, attachment scopes, health signals, section states, and — the field you extend — `operationalControls: [{ key, label, commandIds[] }]`. **A declared-but-unsupplied section fails the frontend `prebuild`**, and that gate is the model for the one this phase needs.

**Phase 4** rebuilt six embedded sections. Every value traces to a canonical row; three-state envelopes throughout.

**Phase 6** shipped custom roles and tiered access (`data-tier` = `operator | member | visitor`).

**Phase 8** built the terminal. The parser maps to registered handlers and never constructs an intent. Suggestions match rows exactly, proven across 392 cases.

**The hardening pass** made confirmation panel-native: async, single-flight, focus-contained inside a container that already contains focus, escape resolving `cancelled`. It also found that **a Promise is always truthy**, so `if (!confirmDestructive(...))` against an async function proceeds without asking — invisible to lint and to browser tests. Nested modality inside this panel is a solved problem with a scar.

-----

## 1. Rules

1. **Repository truth beats this brief.** Every phase found errors in its own: Phase 8’s row arithmetic was stale, 7.2 found the database already refused a value the brief said it accepted, the hardening pass found a guard failing open. Contradicting this document is a valuable finding.
1. **Gather your own context before planning.** Read the recursive closure report’s §E, then `actionSheetBlock.jsx` in full, then Phase 2’s contract shape and its compiler validation.
1. **The renderer contains no recipe knowledge.** No field names, no option sets, no validation rules, no conditional logic specific to any recipe. `commandPanelOperationsIsolation.mjs` must extend to cover it.
1. **The panel’s visual language does not change.** New behaviour inside the existing shell.
1. **Do not regress Phases 0–8, the hardening pass, or the recursive closure.** Run their suites and report. The freeze must stay green or produce a justified diff.
1. **Migrations may be needed for the contract**, under the standard sequence. Nothing else.
1. Another agent may be active. If a file appears mid-edit, note it rather than treating it as truth.

-----

## 2. Recon

Report before designing. **§2.1 is the section the gate depends on.**

**2.1 — Classify all 32 sheets by what they actually are.** They are not all forms. From the inventory: `CreateChannelSheet` is a form; `ModerationQueueSheet` is a list with actions; `AuditHistorySheet` is a paged read; `MemberListSheet` is a searchable roster; `VerseStatsSheet` is a read-only display; `RestrictedChannelsSheet` and `PinnedPanelSheet` are pickers.

**A form declaration does not describe a queue.** Determine the full taxonomy — how many kinds of surface exist across the 32 — because the declaration vocabulary must cover every kind or the phase does not finish.

**Report the count per kind.** If one kind has a single member, consider whether it earns a vocabulary or belongs somewhere else.

**2.2 — Per sheet: every field, every option set, every validation, every default, every conditional.** This is the raw material the declaration must express. Be exhaustive — a field missed here is a field the migrated control silently loses.

**2.3 — Which option sets are static and which are runtime.** `KIND: text` is a fixed enum. `In room: #Media` is live state — the room list comes from hydrated recipe data, not from a contract.

**This is the crux of the design.** A declaration can name a static enum inline. It cannot inline a room list. So the declaration needs a way to say *this field’s options come from this source*, and that source must itself be contract-declared or the panel is back to knowing what a room is.

**2.4 — Which sheets overlap an existing embedded section.** Phase 4 rebuilt six sections and Phase 7 rebuilt Diagnostics. `MemberListSheet` versus the Members section; `RecipeDiagnosticsSheet` versus Diagnostics; `VerseStatsSheet` versus Insights. **Some of these may not need migrating at all — they may need deleting**, because the section already does the job.

**2.5 — What is already unreachable.** Phase 0a found `DeferredFeatureSheet` registered with an opener intent no command emits. Find the rest. **Report; do not delete yet** — see §6.

**2.6 — Nested modality and self-held state.** Which sheets open a confirmation, a picker or a second overlay; which load, paginate or hold selection. The recursive closure costed roughly a third as awkward for these reasons. `RecipeResourceMaterials` already had a live bug where a picker closed itself on a parent rerender.

**2.7 — The submission path per sheet.** Which route, which payload, which authority. This is what the declaration binds to and it must not change — the migration relocates the surface, not the write.

-----

## 3. The declaration

Design it against every kind §2.1 found, not just forms.

### 3.0 — The extension is ADDITIVE, and that is a constraint

All seven recipes already declare `operationalControls: [{ key, label, commandIds[] }]`, and the panel renders rows from it today. **The new detail is added alongside that, per recipe, per control.** Nothing existing is replaced or removed.

Three consequences, each load-bearing:

- **A control carrying no new declaration must render exactly as it does today** — its row, its command, its existing destination. This is what allows migration one control at a time. A shape change that requires all seven recipes to move in lockstep would break the panel mid-phase.
- **The contract validator accepts both shapes during migration**, and only tightens once every control has moved. Phase 2 built the contract versioned and validated at compiler import; follow that mechanism rather than working around it.
- **The migration is finished when no control lacks a declaration**, at which point the unsupplied gate (§3.8) can be made strict. Report that as the end state rather than assuming it arrives on its own.

**And note where the volume actually is.** The renderer is one component. **The declarations are 32 hand-authored control definitions across seven recipes**, each needing every field, option set, default and validation from §2.2 transcribed correctly. A field missed in a declaration is a field the migrated control silently loses, and no test knows it was supposed to be there. Treat the declarations as the bulk of the phase, because they are.

### 3.1 — What a control declares At minimum, per §2.2’s raw material: fields with types, labels, placeholders, defaults, requiredness, validation, and the command or route it submits to. Consider what a list, a picker and a read-only display each need instead.

This sits **beside** the existing `key`, `label` and `commandIds[]`, per §3.0.

**3.2 — Field types.** Derive them from §2.2 rather than inventing a general-purpose form language. **Prefer few.** A vocabulary that covers 32 real surfaces is worth more than one that could theoretically cover anything, and every type is a branch the renderer must carry forever.

**3.3 — Dynamic option sources, per §2.3.** The design problem. A declaration says *this field’s options come from source X*; the panel resolves X without knowing what X means. Determine what a source is — a hydrated state path, a declared entity from Phase 2’s `countableEntities`, a route — and how the panel resolves one generically.

**Do not let a source become a recipe branch.** If resolving a source requires the panel to know that `rooms` means Channel Hub rooms, the design has failed and the isolation grep will say so.

**3.4 — Validation.** What the declaration can express and what it cannot. Note that server-side validation already exists on every submission path and is not being replaced — declared validation is for telling a person before they submit, never for safety.

**3.5 — Conditional visibility.** Whether any field’s presence depends on another’s value, per §2.2. If none does, say so and do not build it.

**3.6 — Capability gating per control**, and per field if §2.2 warrants it. Phase 1’s capabilities are the vocabulary. Phase 6’s three states — enabled, disabled-with-reason, absent — apply here as everywhere.

**3.7 — Result handling.** Submission returns a Phase 0 typed result. The panel stays open, renders the result in the body, and reports what happened. This is Phase 8’s §C behaviour and it is not being redesigned.

**3.8 — The unsupplied gate.** Phase 2 made a declared-but-unsupplied section fail the frontend `prebuild`. **A control declaring a field type, a source, or a command that does not exist must fail the same way** — at build, not at render.

-----

## 4. GATE

**Do §2 and §3. Report. Do not migrate a single sheet until authorized.**

The gate report must contain:

**4.1 — The taxonomy.** All 32 classified, with counts per kind and the raw material per sheet.

**4.2 — The declaration vocabulary in full**, with per-decision reasoning, and **a worked example**: `CreateChannelSheet` expressed entirely as a declaration, alongside its current hand-written source, so the two can be compared line by line. **Show the additive shape** — the existing three fields untouched, the new detail beside them.

**4.3 — The dynamic source design**, and how it avoids becoming a recipe branch.

**4.4 — What the vocabulary cannot express**, and which sheets that leaves. **Be honest here.** A sheet that does not fit is either a vocabulary gap, a candidate for deletion per §2.4, or a genuine exception — and an exception must be argued, not assumed.

**4.5 — The migration order**, easiest first, with the awkward third named.

**Everything downstream — the renderer, the migration, the deletion — waits.** Structure the work so the gate does not idle you: the renderer’s non-recipe-specific scaffolding can be designed against the vocabulary while the gate is open.

-----

## 5. The renderer and the migration

After authorization.

**5.1 — The renderer** lives in the panel, reads a declaration, and renders in the panel’s own style inside the body. It contains no recipe knowledge — extend `commandPanelOperationsIsolation.mjs` to cover it, and make the extension part of the deliverable rather than an afterthought.

**5.2 — Migration, per control**: declare it, render it, prove it does what the sheet did, then remove the sheet. **One at a time, in §4.5’s order.** A migration that moves ten and proves none is worse than one that moves three and proves each.

**5.3 — The submission path does not change.** Same route, same payload, same authority. If a migration appears to require changing a write, stop and report.

**5.4 — Nested modality**, per §2.6. Confirmation is already panel-native and single-flight. A control that needs a picker inside the body is a different problem from one that needs a modal, and the body is the answer wherever it can be — the panel does not need a second layer if the first one can hold the content.

**Remember the scar:** a Promise is always truthy, and a guard against an async function fails open invisibly. Anything gating on a confirmation must be awaited.

-----

## 6. Deletion

**Count what depends on something before removing it.** 7.2 §H6: a branch a prior brief called dead code was certified by **1,512 of the freeze’s 3,024 cases**. Deleting the readers would have been more expensive than adding a writer.

Per sheet, before deletion: what references it, what tests assert it, how many freeze cases cover its destination, and what the freeze diff will look like.

**Then delete it properly.** The component, its registry entry, its intent case if nothing else reaches it, and its tests. A sheet left registered but unreachable is what Phase 0a found with `DeferredFeatureSheet` and it is not an improvement.

**The freeze will change**, and substantially — 35 rows move from `sheet` to whatever the new destination shape is. Regenerate deliberately and justify the diff row by row. **Check the freeze’s comparison list against its generation list first**: it has failed to measure what it generates four times in this program, most recently by being structurally blind to a whole section.

-----

## 7. What must not regress

- **Typed results**, **the confirmation boundary** (async, single-flight, panel-native), **the parser never constructing an intent**, **suggestion/row parity**.
- **The shared authority** — `verseAuthorityParity.mjs` and `verseAuthorityMatrix.mjs`.
- **Recipe-identifier isolation** — extended to the renderer.
- **Phase 6’s zero access change** and the three row states.
- **The three-state rule** and the health projection boundary.
- **Design Studio, untouched.**
- **`npm run e2e:panel`** — all four actors green after every migration. It is the fastest real signal that a control broke.
- **The recursive closure’s policy repairs** — nothing here touches the database, but the E2E outsider actor is the proof they still hold.
- **The freeze** — regenerated deliberately, justified row by row.

-----

## 8. Verification

- **Every migrated control does what its sheet did**, proven by exercising it, not by comparing declarations.
- **The renderer contains no recipe identifier**, by the extended grep.
- **A declaration naming a nonexistent field type, source or command fails the build**, per §3.8.
- **The synthetic eighth recipe still produces a working panel** — Phase 2’s proof, now including controls. **This is the strongest available evidence that the declaration is genuinely generic**, and it should be run.
- **Browser evidence** for the awkward third: nested confirmation, self-held state, pickers.
- **`npm run e2e:panel`** green for all four actors.
- **Freeze diffs**, justified row by row.
- Prior-phase suites run and reported. Pre-existing red: `showcaseCommandsContract` 46/49, `designStudioProductionIsolation` 10/12, `designStudioR4AuthorityApply` 11/12, `showcaseCatalogCompilerContract` 62/63, frontend lint 23 errors / 85 warnings.

**Cautions, and this program’s record of how defects actually arrive:**

1. **A Promise is always truthy.** The hardening pass found a destructive-action guard proceeding without asking, invisible to lint and browser tests.
1. **Before deleting something, count what certifies it.** 1,512 of 3,024 freeze cases covered a branch called dead code.
1. **The freeze has failed to measure what it generates four times.** Check its comparison list against its generation list.
1. **An approximated fixture does not throw here — it quietly produces a smaller, wrong answer.** 5d passed 35 of 35 tests against a timestamp format production does not use.
1. **Cleanup must survive a thrown assertion.** The hardening pass’s E2E left a production write behind because cleanup sat at the end of the happy path.
1. **A stateful surface can close itself on a parent rerender.** `RecipeResourceMaterials` lost an in-progress selection that way, and the body is a busier parent than a sheet was.
1. **The hardest defects in this program were never what the brief worried about.** None was found by reading a design.

-----

## 9. Report

`doc_key='sheet_elimination_report'`:

- **A — The taxonomy.** All 32 classified, raw material per sheet, overlaps with existing sections, and what is already unreachable.
- **B — The declaration.** The vocabulary in full with reasoning, the worked `CreateChannelSheet` example showing the additive shape, the dynamic source design, and **what it cannot express**. Confirm explicitly that an undeclared control still renders as today, and state when the unsupplied gate can be tightened.
- **C — The renderer.** Where it lives, how it stays generic, and the isolation extension.
- **D — Migration.** Per control: declared, rendered, proven, sheet removed. In order.
- **E — Deletions.** Per sheet: what depended on it, what was removed, and the freeze diff.
- **F — Exceptions.** Anything not migrated, with the argument. **Design Studio is the only pre-authorized one.**
- **G — Verification.** Everything from §8, including the eighth-recipe proof.
- **H — Findings.** Anything the grounding documents got wrong. Anything the deployment needs.
- **I — The ledger.** Updated.

-----

## 10. Exit test

> `actionSheetBlock.jsx` contains no recipe-specific component; every control a recipe declares renders in the panel body from its declaration alone; the renderer names no recipe; and a synthetic eighth recipe declaring a control produces a working form with zero panel file changes.

The last clause is the one that proves the phase rather than describes it. Phase 2 used exactly this test to show the panel need not know a recipe, and it passed. **Controls were the part that clause could not reach then.** If it passes now, the principle holds everywhere.
