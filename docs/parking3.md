# BRIEF — Translation Layer Alignment and Tuning

**Executor:** Claude Code (Opus)
**Grounding:** `doc_key='variant_reachability_audit'`, `doc_key='translation_layer_v2_report'`
**Output report:** `doc_key='translation_layer_alignment_report'`
**Instrument:** the harness built in the audit (`tests/runVariantReachabilityAudit.mjs`, `tests/variantReachabilityCorpus.mjs`). Every claim in this brief is measurable with it. **Re-measure after every change; a change that does not move its number is reverted.**

**The governing principle, from the owner:** the model must know what every decision it makes affects — including what each preset actually sets and what each layout favours. All data laid out cleanly for it; then it translates; then the platform assembles. Nothing the model needs to reason with should be withheld from it.

---

## 0. Scope and rules

### The six workstreams

| # | Workstream | Source finding | Risk |
|---|---|---|---|
| A | Repair-not-discard in the resolver | G-1 | low |
| B | Bind Channel Hub v2 | G-3 | low, operator-gated |
| C | Showcase verse-title successor | G-4 | **high — normative contract bytes** |
| D | Full presentation payload → overrides become reachable | G-2 / D.3 | medium |
| E | Layout intent payload → convergence correction | D.2 | medium |
| F | Description sufficiency and honest refusal | G-5 | **high — false rejections are the worst outcome** |

### Out of scope

Command Panel V2 and any variants it may introduce. New presets, layouts, or recipes. Gradient reachability (G-6). The advisory diagnostic tier (G-7). The stale boundary counts and three pre-existing red suites (G-8) — report only.

### Hard rules

1. **No threshold is lowered anywhere.** C corrects a role's *classification* under WCAG so it is held to the floor its rendered size earns. That is not a loosening, and nothing else in this brief touches a floor.
2. **Do not invent product copy.** Where D and E need descriptive text that does not exist, author it in the product surface it belongs to (layout catalog, preset catalog) as a deliberate, reviewed addition — never as strings synthesised inside the prompt builder. The audit's own rule stands: the translation layer must not quietly disagree with the product.
3. **Measure before, measure after.** Every workstream states its metric. Report both numbers.
4. Repository truth beats this document. Report drift.
5. No deploys, commits, pushes, or contract binding without explicit authorization. Preserve unrelated dirty work. Another agent may be active — no state-changing git commands.

---

## A. Repair, don't discard

**Approved.** The platform already repairs foregrounds to their floor on derived beds via `accessibleOnAll`, unsupervised, deterministically. On declared relationships it discards the entire Verse. This closes that asymmetry — the two-tier architecture the audit identified in C.4 becomes one behaviour.

### A1 — Behaviour

On a blocking contrast diagnostic during `resolvePlan`'s presentation step:

1. Compute repairs via `colorRepair.repairSuggestions` at the **unchanged** required ratio.
2. Apply the repaired value to the failing coordinate.
3. Re-run the dry-run.
4. If clean, apply and continue. If still blocking, repeat **at most twice more**, then discard as today.

Repair is a **resolver** behaviour, not a Design Studio behaviour. Design Studio's owner-facing path is unchanged — an owner choosing an illegible colour still gets a blocking diagnostic and a suggestion, because an owner is present to decide. A generating model is not.

### A2 — Constraints

- Repair only the **foreground** of a failing pair, never the bed. The bed is likelier to be the thing the description asked for ("a deep green background"), and repairing it would silently overwrite the user's stated intent.
- If a bed-only failure is unrepairable by that rule, discard as today and record it as a distinct outcome class.
- Never repair a value the plan did not override. If the failure is between two preset-supplied values, that is a **shipped preset failing on its own** — a platform defect, not a generation defect. Record it loudly; the corpus asserts all 24 presets are clean, so this should never fire.
- Record every repair on the result: coordinate, original value, repaired value, measured ratio before and after, and how many attempts. A silently repaired Verse is a Verse whose owner does not know their colour moved.

### A3 — Surface it

The result screen already shows the chosen layout and preset in plain language. Where a repair occurred, say so in one line — *"The title colour was deepened slightly so it stays readable on that background"* — and let the owner adjust it in Design Studio. Do not hide the adjustment.

**Metric:** directed coordinate plans blocked by the dry-run. Baseline post-audit is 2.6% (1/39). Target: **0%**, with the one remaining case (`featuring_heading` at 4.16/4.5) repaired rather than discarded.

---

## B. Bind Channel Hub v2

**Approved.** `sha256:a6862aa5…` is registered, reviewed, frozen, and bound to nothing. It moves `domain_mast.verseTitleColor` to `text.readable.large` at 3:1 — the floor a 24px weight-500 role earns under WCAG 2.2 — and widens four font enums. It carries a guard that reads the real stylesheets and fails if any band drops below 24px.

### B1 — Sequence

1. Confirm the successor is complete and its guard passes on current stylesheets.
2. Confirm `designStudioDefaultBindingPolicy` currently stamps v1 for Channel Hub and identify the exact change to stamp v2.
3. **Report and stop for authorization.** Binding is an operator action.
4. On authorization: bind, then verify — a new Channel Hub Verse carries the v2 hash; `#6B7280` on the mast title passes where it blocked at 4.04/4.5 under v1; the choice space rebuilds against v2 and now describes 3:1 for that relationship.

### B2 — Existing Verses

Determine what happens to Channel Hub Verses already bound to v1. Report the migration posture — do they stay on v1, is rotation supported, is it required? **Do not rotate anything without separate authorization.**

**Metric:** `domain_mast.verseTitleColor` colour space freed. The audit measured 8.7% for that coordinate and 9.7% for `verse_shell.hubBackground`. Verify against the sweep after binding.

---

## C. Showcase verse-title successor

**Approved, and this is the highest-risk item in the brief.** It authors normative contract bytes.

`verse_identity.verseTitleColor` renders 30–116px at weight 500 in every layout and every band — unambiguously large-scale everywhere — and is held to 4.5:1 with no reviewed successor.

### C1 — Mirror Channel Hub v2 exactly

Do not invent a treatment. Read how `sha256:a6862aa5…` was authored and reproduce that shape for Showcase: the `text.readable.large` classification at 3:1, the same contract-successor mechanics, the same versioning and hash discipline, **and the same stylesheet-reading guard** that fails if the role ever stops rendering as large text.

Change **only** that one relationship. Any other difference between the Showcase v1 and v2 contracts is out of scope and must be reported, not included.

### C2 — Verify the premise independently

Before authoring, re-derive the rendered sizes from the stylesheets yourself rather than trusting the audit's table. Report the measured size and weight per layout and per responsive band. **If any band renders below 24px, or the weight is below 500 anywhere, stop and report — the premise fails and the successor must not be written.**

### C3 — Gate

Author the successor, register it, and **stop.** Do not bind it. Report the hash, the diff against v1, the guard, and the verification. Binding is a separate authorization, as in B.

**Metric:** after binding, [3.0, 4.5) failures on that coordinate — 17.4% of its failures in the audit — become passes. Verify with the sweep.

---

## D. Show the model what it is choosing

**The finding:** 0 of 120 organic plans carried a single coordinate override. The continuous space — five to six orders of magnitude larger than the discrete space — is entirely unused unless a colour is named.

**Two causes**, both fixable:

1. Structure rule 4 says *"Zero overrides is the common, correct answer."*
2. The model is never shown what the chosen preset sets, so *"something the preset does not already give"* is unanswerable, and the safe reading of an unanswerable condition is no.

### D1 — The shape problem

Layout, preset and overrides are decided in **one** structure call, so the preset's values are not known when the prompt is built. Three options; choose on evidence and report the reasoning:

| Option | Cost |
|---|---|
| **(a)** Serialize every preset's full entries in one call | Prompt budget. 10 presets × 14 coordinates is likely 4–5k characters against a 6,000 budget already carrying 3.7–4.3k. Probably infeasible — measure before dismissing. |
| **(b)** Split the structure call: choose layout + preset, then a second call given that preset's actual entries chooses overrides | One extra call, ~4s. Flow is at 6.5s against a 20s target, so this fits. |
| **(c)** Raise the prompt budget and take (a) | Measure quality and latency impact; a bloated prompt degrades selection. |

**(b) is the expected answer** — it is the only option that shows the model the *actual* values it is deciding against — but measure rather than assume.

### D2 — What the payload must carry

For the chosen preset: every coordinate it sets, with its concrete value, and every coordinate it **inherits** (so the model knows which are at recipe base and therefore untouched by the preset). For every coordinate: its bounds, its own font allowlist where applicable, and — from the audit's F-2 — the contrast relationships it participates in, on both sides.

The audit already added `readsOn` / `bedFor`. This extends the same principle: **the model should be able to reason about the consequence of any value it sets.**

### D3 — Retune rule 4

Rule 4 exists to stop a model restating an entire preset, which is a real risk. Replace the blanket discouragement with a bounded invitation: overrides are appropriate where the description names or strongly implies a specific quality the preset does not carry; cap remains at 6; **moving one side of a contrast pair means moving both** (rule 6, already added).

Do not swing to the opposite failure. A model overriding eight coordinates on every Verse has replaced curated presets with noise.

### D4 — Measure

Re-run the 60 organic briefs.

| Metric | Baseline | Target |
|---|---:|---|
| Plans carrying any override | 0/60 | **a real rate — report it, do not force it** |
| Mean overrides per plan | 0 | between 0 and 3; above 3 sustained is over-correction |
| Blocking dry-run rate | measure | **must not rise** — with A in place, repairs absorb misses, but a rising raw rate means the model is choosing worse |
| Distinct presets appearing | 19/24 | should not fall |

**No target rate is prescribed for override usage**, deliberately. Report what emerges and let the owner judge whether generated Verses now carry the right amount of individuality. This is a product judgement, and the number is the input to it.

---

## E. Layout intent

**The finding:** Channel Hub gives 75–80% of briefs Switchboard; Community Map appeared once in forty. Reader mildly converges. Showcase does not converge at all and under-selects its own canonical.

That asymmetry is the diagnostic: convergence is not a global model habit, it is **per recipe**, which points at the layout descriptions rather than the model.

### E1 — Audit the descriptions first

Read all nine layout catalog entries. For each, determine whether it describes **what the layout favours** — the kind of space it suits, the shape of use it rewards, when to prefer it over its siblings — or merely what it looks like.

Compare across recipes. The hypothesis worth testing: Showcase's three read as genuinely different *purposes*, while Channel Hub's alternatives read as visual variations of the canonical. Report per recipe.

### E2 — Author intent where it is missing

Where a layout lacks a statement of what it favours, **author it in the layout catalog** — the product surface it belongs to — not in the prompt builder. Each should say what kind of community, archive or gallery it suits and what it is better at than its siblings.

**This is product copy and must be reviewed.** Draft it, report it in full, and flag it for the owner's approval before treating it as final. Do not rewrite descriptions that are already adequate; the audit's F3 lesson stands — an untested assumption that copy is the problem cost a revert last time.

### E3 — Serialize it

Confirm the layout intent statements reach the serialized prompt intact, uncapped and untruncated.

### E4 — Measure

Re-run the 60 organic briefs.

| Metric | Baseline | Target |
|---|---:|---|
| Channel Hub canonical rate | 75% | **toward 40–55%.** Not 33% — canonical layouts are canonical for a reason and some over-selection is correct. |
| Community Map appearances | 1/40 | non-trivially above zero |
| Reader canonical rate | 38% | hold |
| Showcase canonical rate | 32% | hold — do not "fix" a recipe that is not converging |
| Layout coverage, directed | 9/9 | must hold at 100% |

**Do not tune toward uniformity.** A layout that is genuinely right for most briefs should win most briefs. The defect is a layout that is never chosen despite being right for some briefs — that is what Community Map at 1/40 suggests and what E is correcting.

---

## F. Description sufficiency and honest refusal

**The finding:** `recipe_unresolved` fired zero times in 80 classification calls. "A shop. I sell candles." → Showcase. "A booking system for a village hall." → Channel Hub. "Something for my dog." → Showcase. Six of twenty ambiguous briefs described products Rora does not make; every one produced a confident Verse of the wrong kind.

**This is the most delicate workstream in the brief, and the failure modes are asymmetric.**

### F1 — The asymmetry, stated plainly

A wrongly-accepted description produces a Verse the user can reroll or discard. Cost: seconds, and one discarded row.

A wrongly-**rejected** description tells a real person their idea does not belong on the platform. Cost: that person leaves, and you never learn why.

**Therefore: when uncertain, generate.** Refusal is a last resort, and every threshold in this workstream must be tuned to that asymmetry rather than to a balanced error rate.

### F2 — The axis is determinability, not recognisability

The criterion is **"does this determine a shape?"** — never *"do I recognise this subject?"*

This distinction is load-bearing and easy to get wrong. *"banana fish"* is a real manga; someone wanting an archive about it is making an unremarkable request. Any rule shaped like *if I do not recognise this, refuse* rejects them — and with them every niche interest, every non-English subject, every in-group term, and every subject that postdates the model's training. That rejection surface **grows over time** and skews hardest against exactly the users worth having: people with specific, unusual obsessions who cannot find a home for them elsewhere.

Shape is frequently determinable without knowing the subject at all. *"A banana fish archive"* — the word **archive** alone determines Reader. The subject is irrelevant to the decision.

**The inversion to hold onto:** out-of-scope requires *more* understanding than generation does, not less. *"A booking system for a village hall"* is refusable precisely because it is perfectly clear. Therefore **confusion routes to a question; only clarity may route to a refusal.** A classifier that refuses because it is confused has the logic exactly backwards.

### F2a — Mechanism: judge in the call you already make

Do **not** build a separate gate, heuristic, or scoring pass. The recipe classification call already reads the description; extend its structured output to carry the determinability judgment as an additional field.

This costs no extra latency and no extra call. More importantly, it is the only place in the pipeline that reads the description **for meaning** — any gate placed before it is deciding without looking.

The field should carry: the outcome (§F3), and where the outcome is *clarify*, the specific thing that is missing, so the question asked of the user is concrete rather than generic.

### F2b — Length: a noise floor, not a policy

**Word or character minimums are prohibited as a sufficiency gate.** Length and determinability are not correlated in the direction such a rule requires:

- *"A small poetry press"* — four words, fully determinable. Subject, scale and recipe all fall out of it.
- *"I want to make a thing where people can come and see stuff and maybe talk about it if they want to, I'm not sure yet"* — twenty-eight words, determines nothing.

A minimum rejects the first and passes the second, which is precisely backwards. The failure is structural: a length rule fires **before anything reads the description**, so it cannot distinguish terse-and-clear from rambling-and-empty.

Retain only a **noise floor** — a few characters, sized to catch `"?"`, `"a"` and empty submissions and nothing else. That is a sanity check on the input field, not a judgement about the request. Report the exact floor chosen and confirm against the corpus that it rejects nothing in the genuine-and-sufficient set.

### F3 — The three outcomes

| Outcome | When | Response |
|---|---|---|
| **Generate** | a shape is determinable, even loosely | proceed |
| **Clarify** | a real intent is present but underspecified | one specific question naming what is missing, then generate on the answer |
| **Out of scope** | a determinable intent Rora does not serve — commerce, scheduling, directories, audio | say plainly what Rora makes and what this would need, without pretending it was nonsense |

**Clarify is the important middle**, and it is where most of the six ambiguous briefs belong. "Somewhere to keep my bookmarks organised" is not nonsense and is not out of scope — it needs one question about whether they want it readable by others.

Every refusal must say **why**, in the user's terms, and offer the nearest thing Rora can do. Never *"invalid description."*

### F4 — Build the corpus before tuning

Assemble and label, before changing anything:

- **Genuine-and-sufficient**, including terse ones — "a small poetry press", "notes on bookbinding", non-English, lowercase, no punctuation, no capitals. These **must** generate. Any rejection here is a P0 failure.
- **Recognisability stress set** — this is the set that catches the F2 failure mode, and it must be substantial. Real but obscure subjects, fandom and in-group terms, non-English subjects, invented project names, and subjects that plausibly postdate the model's training: *"a banana fish archive"*, *"kaiseki notes"*, *"a wall for my risograph zines"*, *"somewhere for the Tuesday sanshin group"*. Every one **must** generate or clarify. **A refusal here is the specific defect F2 exists to prevent** and blocks the workstream exactly as a P0 does.
- **Genuine-but-underspecified** — should clarify. Include descriptions whose subject is clear but whose shape is not.
- **Out of scope** — the six from the audit plus more commerce, scheduling, directory and audio cases. Note that each is *determinable*; that is why it can be refused at all.
- **Genuinely empty of content** — "?", "asdfgh", a single character, pure punctuation. These may refuse, and this set should be **small**, because it is the only set where refusal is unambiguously right.

Report the corpus in full. Its composition determines what gets tuned, so it must be visible for the owner to argue with.

**The corpus is the real safeguard.** No rule chosen here is trusted on its own reasoning — the labelled set is what would catch a wrong one regardless of how it was implemented. Build it before changing any behaviour, and never adjust a label to make an implementation pass.

### F5 — Tune, and measure both errors

Implement the three-outcome classification. Then measure on the corpus:

| Metric | Requirement |
|---|---|
| False rejection rate on genuine-and-sufficient | **0%. Non-negotiable.** Any single failure blocks this workstream. |
| False rejection rate on the recognisability stress set | **0%. Non-negotiable.** A refusal here means the classifier is judging the subject rather than the shape. |
| Noise floor rejects nothing outside the empty set | must hold |
| Out-of-scope correctly identified | report; a miss here is cheap |
| Underspecified routed to clarify | report |
| Empty correctly refused | report |

If 0% false rejection cannot be achieved without accepting most out-of-scope descriptions, **accept them.** Ship the loose version and report the trade-off. The audit's own framing holds: a description with no home is a **product finding**, and evidence of what users want that Rora does not do is worth more than a clean rejection rate.

### F6 — What refusal must never be

Not a lecture, not a form-validation error, not a judgement on the subject. One or two sentences, specific about what is missing or what Rora makes, and the description preserved so the user can edit rather than retype.

---

## Execution order

1. **A** — repair-not-discard. Contained, immediate value, no authorization needed beyond this brief.
2. **B** — Channel Hub v2. Report, gate for binding authorization, then verify.
3. **C** — Showcase successor. Verify the premise, author, register, **stop before binding.**
4. **E** — layout intent. Audit first, draft copy for review, then measure.
5. **D** — presentation payload. After E, so the two prompt changes are measured separately rather than confounded.
6. **F** — sufficiency and refusal. Last, because it changes what reaches the pipeline at all and should be measured against a pipeline that is otherwise stable.

Re-run the full audit harness after D, E and F. Report each workstream's metric against its baseline.

---

## Reporting

`doc_key='translation_layer_alignment_report'`:

- Files created and modified, with reasons
- **A:** repair rate, outcome classes, what a repaired Verse looks like end to end
- **B:** binding readiness, existing-Verse posture, post-binding verification
- **C:** independently re-derived sizes, the successor hash and diff, the guard, and the explicit statement that it is registered and unbound
- **D:** which option was chosen and why, latency delta, override rate and distribution
- **E:** the per-recipe description audit, every line of drafted copy in full for review, convergence before and after
- **F:** the full labelled corpus, both error rates, the trade-off taken, and the exact user-facing copy for each refusal path
- Every metric before and after; anything reverted for not moving its number
- Anything suggesting this brief is wrong