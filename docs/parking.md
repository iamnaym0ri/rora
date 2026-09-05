Claude Opus Analysis Brief — Rora Intelligence Cost/Model Right-Sizing + End-to-End Product Proof

Re-evaluate Translation, Observer escalation, Naming, and real Verse creation from actual production behavior

Executor: Claude Opus
Mode: Read + measured analysis + bounded live verification
Primary goal: Determine whether Rora is using more model intelligence and spend than the actual workloads require, then prove the full Self-Verse creation path works end to end.

This is not a redesign of Intelligence Core.

The Intelligence Core architecture is now production-green. This task is about right-sizing the models and escalation policy running through it.

Do not assume the currently active model choices are optimal merely because they passed compatibility tests.

0. Mission

Rora is still early-stage. The priority is:

correctness
→ speed
→ low cost
→ escalation only when needed

The operator's concern is that the current production routes may be overpowered for the actual work.

Current effective shape to verify from production, not assume:

Translation       → currently OpenAI deep tier
Aesthetic Naming  → OpenAI fast/vision tier
Observer          → Anthropic fast → balanced → deep tiers

The questions are:

What does Translation actually ask the model to do?

How much reasoning does it genuinely require?

Which cheaper/faster model preserves the same accepted Verse result quality?

Does Observer merely sweep every five minutes, or does it actually spend money every five minutes?

Does Observer escalate only when the cheap tier cannot confidently resolve the problem?

Can a real user create a Verse end to end right now through the production system?

Are Translation and Aesthetic Naming both genuinely working in the user-facing creation path?

Produce evidence, not intuition.

1. Do not begin with model names

First inspect the actual workload.

For Translation, reconstruct the exact information flow from the user request to provider invocation.

Document, in plain language:

what the user gives Rora
what deterministic code has already derived before the model call
what choices/options the model is shown
what schema it must return
what freedom the model has
what decisions are genuinely ambiguous
what downstream validation catches
what happens if it chooses badly

The operator's hypothesis is:

Rora already does most of the hard work. Translation may primarily be selecting/matching from constrained choices and filling a tightly bounded structured object rather than performing open-ended deep reasoning.

Test that hypothesis against the code.

Do not call the workload "simple" or "complex" before inspecting the actual prompts, schemas, candidate sets, validators and retry behavior.

2. Translation workload decomposition

Break Translation into its actual call roles:

translation.recipe
translation.structure
translation.framing
translation.overrides

For each role determine:

input size
number of candidate choices
schema complexity
semantic ambiguity
amount of free-form generation
amount of deterministic validation afterward
whether reasoning is actually needed
cost of a wrong answer
whether a retry can recover
typical latency
current production model

Then assign each one a measured complexity class:

LOOKUP / MATCH
CLASSIFICATION
BOUNDED STRUCTURED SELECTION
LIGHT SYNTHESIS
MODERATE REASONING
DEEP REASONING

Do not force all Translation calls onto one model if the work clearly differs by role.

3. Translation model-right-sizing experiment

The current deep model is the baseline, not the winner by default.

Build a bounded evaluation using real planner inputs and real schemas.

At minimum compare the registered models that can actually serve the Translation contract:

OpenAI:
- gpt-5.4-nano-2026-03-17
- gpt-5.4-mini-2026-03-17
- gpt-5.5-2026-04-23

Anthropic controls where useful:
- claude-haiku-4-5-20251001
- claude-sonnet-5

Do not use models that have not passed the required schema/capability proof.

Evaluation corpus

Use a representative corpus, not six handpicked easy prompts.

Include:

obvious recipe mappings
near-boundary recipe cases
ambiguous descriptions
short descriptions
long descriptions
messy natural language
multi-intent requests
edge cases that previously caused retries
all active recipe families

Prefer an existing test/evaluation corpus if available.

If the repo lacks one, construct a bounded review set and label it clearly as a temporary evaluation corpus.

Do not write production Verses during the model bakeoff itself.

4. Translation success criteria

Measure accepted final plan quality, not whether the API returned JSON.

For every configuration record:

correct recipe
valid structure
valid framing
valid overrides
validation retry rate
failed run rate
calls per accepted Verse
latency per call role
total run latency
input/output tokens
cost per physical attempt
cost per accepted Verse

Where quality cannot be mechanically determined, perform blinded side-by-side judgement against the current production baseline.

The key metric is:

cheapest/fastest model that preserves acceptable final Verse quality

Not:

cheapest API call

A cheap model that causes retries or worse plans is not cheap.

5. Challenge the current "deep recipe" conclusion

The previous small bakeoff found weaker recipe classification agreement:

Anthropic fast: 5/6
OpenAI fast:    4/6

That was enough to reject immediate retiering, but six examples are not enough to permanently justify GPT-5.5 for the highest-volume production path.

Re-test translation.recipe on a materially larger and more representative corpus.

Specifically determine whether:

GPT-5.4 Mini

is a better middle ground than both Nano and GPT-5.5.

The operator does not require maximal intelligence.

The requirement is:

reliable constrained selection
moderate intelligence
fast response
low cost

If Mini matches GPT-5.5 closely enough on real recipe decisions, prefer the cheaper/faster route.

If GPT-5.5 remains materially better, keep it and show the evidence.

6. Per-role routing is allowed

Do not assume all four Translation roles should share one tier.

Possible outcome to test, not assume:

recipe      → Mini
structure   → Mini or Nano
overrides   → Nano or Mini
framing     → Mini

or another measured mix.

framing may require more synthesis than recipe selection.
overrides may be nearly pure constrained selection.
structure may sit somewhere between.

Use evidence.

The Intelligence Core exists specifically so routing can differ by workload.callRole without rewriting the planner.

7. Speed matters

For user-facing Verse creation, latency is a first-class requirement.

Measure:

p50
p95
full Verse-generation wall time
slowest call role
retry contribution

The operator does not want a "smartest possible model" if users are staring at a loading state while it overthinks a constrained choice.

Produce a final recommendation balancing:

quality
latency
cost

with quality as a hard floor rather than the only optimization target.

8. Observer economics — distinguish sweep cadence from paid-call cadence

The Observer scheduler may wake every five minutes.

That does not mean it should spend provider tokens every five minutes.

Prove the actual behavior.

Over a bounded observation window inspect:

number of scheduler sweeps
number of anomalies inspected
number of anomalies newly confirmed
number of provider calls
number of fast-tier calls
number of balanced-tier calls
number of critical-tier calls
total Observer spend

Answer plainly:

If nothing meaningful is wrong, can Observer run for hours while making zero paid intelligence calls?

If not, explain why.

9. Observer cheapest-first policy

The desired policy is:

deterministic checks first
↓
weakest useful model
↓
only escalate if evidence justifies it
↓
medium model
↓
only genuinely difficult/high-risk cases
↓
deep model

The expensive tier must be exceptional, not routine.

Inspect the actual escalation conditions.

Determine:

What causes FAST?
What causes REASONING?
What causes CRITICAL?
Can a fast result terminate analysis?
Does low confidence alone escalate?
Can one anomaly cascade through all tiers unnecessarily?
Are severity and uncertainty being conflated?
Are deterministic rules capable of resolving cases before LLM spend?

10. Observer spend concern

The previous system report found that a very small number of critical Observer calls consumed disproportionate cost.

Treat that as a real optimization target.

Quantify:

cost per fast analysis
cost per reasoning analysis
cost per critical analysis
percentage of analyses reaching each tier
percentage of Observer spend by tier

Then answer:

Is the current Observer using the right models for an early-stage Rora with modest traffic?

For this stage, prefer the weakest model that can reliably perform each tier.

A possible structure to test:

FAST       → cheapest reliable model
REASONING  → moderate model
CRITICAL   → strong model only when genuinely necessary

Do not remove the critical tier merely to save money. Make it rare.

11. Consider cross-provider Observer efficiency if justified

Observer currently stays Anthropic by design.

Do not change that automatically.

But if the architecture already supports both providers and a registered cheaper model has proven the Observer schema, quantify whether an alternative fast tier would materially reduce cost without harming detection quality.

This is analysis first.

Do not activate a provider change without a separate explicit recommendation and operator approval.

12. Aesthetic Naming

Naming currently uses a cheap vision-capable OpenAI model.

Verify rather than redesign unless evidence shows a problem.

Check:

real image reaches provider
valid title/subtitle/tags returned
fallback remains intact
latency acceptable
per-call cost small

If the current Naming model is already cheap, fast and reliable, say:

KEEP CURRENT NAMING ROUTE

Do not optimize something that is already appropriately sized merely to make the report look busy.

13. Real end-to-end Verse creation proof

After model analysis, test the actual production creation path with a safe test/operator account.

This is not a provider contract test.

Perform what a real user does:

submit Verse description
↓
Translation runs through Intelligence Core
↓
recipe selected
↓
structure generated
↓
framing generated
↓
overrides generated if applicable
↓
validation passes
↓
Verse persists
↓
creation API returns success
↓
Verse can be fetched/opened

Verify:

created Verse exists in production
recipe is correct
builder_config/config persisted correctly
runtime can render/open it
no silent fallback changed semantics
ledger contains all paid attempts
pricing exists for each attempt
routing revision is correct
no accounting gap

Use an explicitly disposable test Verse.

Clean up only through an existing safe product/admin deletion flow if one exists and auditability permits it.

Do not manually delete immutable intelligence evidence.

14. Test more than one Verse

One happy path is not enough.

Create a small bounded set covering materially different recipes.

At minimum:

one obvious/simple Verse
one visually/content-heavy Verse
one community/interaction-oriented Verse
one ambiguous description that tests classification

The purpose is not mass load.

The purpose is to prove:

different recipe paths
→ Intelligence Core
→ actual persisted Verse
→ actual runtime

all still work.

15. End-to-end Aesthetic Naming proof

Where the real product flow naturally invokes Aesthetic Naming, test it end to end as well.

If it is not naturally triggered by Verse creation, call the actual production Naming endpoint through its normal authenticated service path.

Prove:

security token accepted
image accessible
OpenAI called
result valid
product consumer accepts result
ledger/pricing correct

16. Do not destroy current production routing during analysis

Use the paid-evaluation/route-override harness where possible.

Do not casually change active revision 2 while benchmarking.

If a temporary routing revision is necessary:

preview
activate explicitly
run bounded test
rollback immediately
verify effective route restored

Root-gated flow only.

No direct SQL routing changes.

17. Required final recommendation

Produce a simple proposed routing table:

Workload / Role

Current

Recommended

Why

translation.recipe

...

...

quality/cost/latency

translation.structure

...

...

...

translation.framing

...

...

...

translation.overrides

...

...

...

aesthetic_naming.name

...

...

...

observability.fast

...

...

...

observability.reasoning

...

...

...

observability.critical

...

...

...

For each recommendation show only:

quality result
p50/p95 latency
cost per accepted unit
relative saving versus current

Do not bury the operator in token-field trivia.

18. Decision categories

Every route must end in one:

KEEP
DOWN-TIER
UP-TIER
SPLIT BY CALL ROLE
NEEDS MORE EVIDENCE

The default should be the smallest model that clears the quality floor.

19. Implementation rule

This task is primarily analysis and proof.

After the report:

You MAY prepare a draft routing revision with the recommended model changes.

Do not activate it without operator approval.

Do not alter pricing architecture.

Do not redesign Intelligence Core.

Do not change schemas simply to accommodate a weaker model.

Do not weaken validation to make a cheaper model "pass."

If the cheapest model fails the existing contract, the model loses.

20. Report artifact

Write:

docs/reports/intelligence-core/model-rightsizing-and-e2e-verification.md

Required sections:

Executive Verdict

What Translation Actually Does

Complexity by Translation Call Role

Translation Evaluation Corpus

Translation Model Comparison

Cost per Accepted Verse

Latency Comparison

Recommended Translation Routing

Observer Sweep vs Paid-Call Behavior

Observer Escalation Analysis

Observer Cost by Tier

Recommended Observer Policy

Naming Verification

Real End-to-End Verse Creation Proof

Multi-Recipe Creation Proof

Ledger / Pricing / Routing Verification

Final Recommended Routing Table

Expected Monthly Cost Direction at Early-Stage Traffic

Remaining Unknowns

Exact Operator Action, if any

21. Keep the final explanation simple

The operator explicitly does not want a giant code-level dump.

The final executive summary should answer in plain English:

Is GPT-5.5 overkill for Translation?
What should replace it, if anything?
How much faster?
How much cheaper?
What quality is lost, if any?

Does Observer spend money every five minutes?
What actually triggers paid calls?
Is escalation appropriately rare?
Which tier is too expensive, if any?

Can a user create a Verse successfully right now?
Did different recipe types work?
Is Naming working?
Did every provider call get accounted and priced?

22. Stop conditions

If production Verse creation fails:

STOP OPTIMIZATION
E2E_CREATION_REGRESSION

Fix/identify the user-facing regression before model-right-sizing continues.

If the cheaper model cannot preserve quality:

KEEP CURRENT ROUTE

Do not force a downgrade.

If Observer is making provider calls on every scheduler sweep with no meaningful anomaly:

OBSERVER_SPEND_POLICY_REGRESSION

Treat as an important defect.

23. Final verdict

End with one of:

MODEL_RIGHTSIZING_GREEN
E2E_VERSE_CREATION_GREEN

plus the recommended routing revision,

or:

MODEL_RIGHTSIZING_BLOCKED

with the exact reason.

The goal is not to make Rora use weak models.

The goal is to make Rora use exactly as much intelligence as each task actually requires, and not one expensive token more.