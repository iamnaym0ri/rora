# Rora Intelligence Core — Implementation and Closure Report

**Date:** 2026-09-04
**Branch:** merged to `main` (13 commits, not pushed)
**Plan:** [`opus-implementation-plan.md`](./opus-implementation-plan.md) · amendments A–D from `docs/parkingLot.md`
**Verdict:** `ALL_13_PHASES_CLOSED_GREEN`

**Production impact: one additive migration and zero change to what users
receive.** Every effective provider route is exactly what it was before this
programme began — Anthropic on all eight routes — because activating a different
one is a root decision the database enforces, not something a build performs.

> **Superseded section note.** §§1–11 below were written when phases 8–13 were
> blocked on a missing credential. The credential was supplied; the remaining
> phases were completed. §§12–18 record that work and take precedence wherever
> the two disagree.

---

## 1. What actually shipped

| Phase | Status | Gate |
|---|---|---|
| 1 · Contracts + registries | **CLOSED GREEN** | isolation 12/12 |
| 2 · Anthropic adapter extraction | **CLOSED GREEN** | byte-equivalence 15/15, baseline 227/227 |
| 3 · Retry + deadline ownership | **CLOSED GREEN** | execution 10/10 |
| 4 · Ledger, durability, valuations | **CLOSED GREEN** | ledger 12/12 + live production proof |
| 5 · Routing authority | **CLOSED GREEN** | routing 14/14 |
| 6 · Admin economics + health | **CLOSED GREEN (backend only)** | admin 11/11, privilege routes 103/103 |
| 7 · OpenAI adapter | **PARTIAL — activation blocked** | mapping 13/13; **live proof outstanding** |
| 8 · Naming → OpenAI | **BLOCKED** | needs credential + image-URL proof |
| 9 · Translation bakeoff | **BLOCKED** | needs credential |
| 10 · Translation → OpenAI | **BLOCKED** | needs 9 |
| 11 · Observer migration | **NOT STARTED** — its live proof **PASSED** (§4) | schema question answered |
| 12 · Health/registry cleanup | **NOT STARTED** | — |
| 13 · Final certification | **NOT STARTED** | — |

**Test totals:** 247 checks across 14 Node suites, plus 107 vitest checks in 3 files.
**All passing.** The pre-existing 227-check baseline is unchanged; 120 of the 247 are new.

---

## 2. Commits

| SHA | Phase |
|---|---|
| `39eef990` | Phase 1 — contracts and registries |
| `b4b2e99c` | Phase 2 — extract the Anthropic adapter, behaviour preserved |
| `f4be2f28` | Phase 3 — the Core owns retry and deadlines |
| `6e090358` | Phase 4 — run/attempt ledger, valuations, durability |
| `83b9bf21` | Phase 5 — one routing authority, Anthropic still effective |
| `ca12e25e` | Phase 6 — Admin economics reads, health truth, privileges |
| `7ff4b61a` | Phase 7 (partial) — OpenAI adapter, activation blocked |

Branched from `main` at `21b5b93e`. **Not pushed and not deployed** — see §7.

---

## 3. Migration

**`backend-logic/scripts/sql/2026-09-04_intelligence_core_ledger.sql` — APPLIED**
to production (OVH, `rora-data-vps.tail3e8e6b.ts.net:6543`) on 2026-09-04.

Eight tables, all additive. Nothing existing was altered or dropped.

| Table | Cols | Rows now | Grants |
|---|---:|---:|---|
| `intelligence_runs` | 15 | 0 | SELECT, INSERT, UPDATE |
| `intelligence_calls` | 32 | 0 | **SELECT, INSERT only** |
| `intelligence_call_valuations` | 11 | 0 | **SELECT, INSERT only** |
| `intelligence_pricing_revisions` | 10 | 0 | SELECT, INSERT, UPDATE |
| `intelligence_pricing_rates` | 7 | 0 | SELECT, INSERT, UPDATE, DELETE |
| `intelligence_routing_revisions` | 9 | 1 | SELECT, INSERT, UPDATE |
| `intelligence_routing_rules` | 7 | 5 | SELECT, INSERT, UPDATE, DELETE |
| `intelligence_accounting_gaps` | 10 | 0 | **SELECT, INSERT only** |

**Procedure.** Dry-run first, inside a transaction that was rolled back, against
the real production schema — which confirmed both FK targets (`public.rora`,
`public.verses`) exist and that all eight tables would create cleanly. Then
applied for real, followed by `notify pgrst, 'reload schema'`.

**Verified outside-in afterwards**, not merely applied:

- RLS enabled with **zero policies** on all eight; `anon` and `authenticated` hold nothing.
- `UPDATE` and `DELETE` on `intelligence_calls` **refused for `service_role`**, proven
  through both direct SQL and the PostgREST client the runtime uses. Immutability is a
  privilege, not a convention.
- Every structural CHECK bites, each verified in its own transaction: a `known_usage`
  row with no tokens, a `priced` valuation with no currency, a completed run with no
  outcome, physical attempts fewer than logical calls, a second active pricing
  revision, and a non-zero-only rule that lets **only a provably-unbilled attempt be
  worth zero**.
- Full round-trip through PostgREST: a run opened, two attempts of one logical
  invocation recorded, six usage dimensions and the service tier read back, proof rows
  removed afterwards as superuser.

Rollback is a commented block at the foot of the file. Dropping valuations loses
derived cost but never usage truth — every amount recomputes from the immutable call
rows plus a pricing revision.

---

## 4. Live proof performed

**The plan's highest-risk technical claim, and it passed.**

*Question:* OpenAI strict Structured Outputs requires every property in `required`,
with optionality as a null type union. The Observer schema requires 4 of 10. The plan
proposed promoting all ten to required and making six nullable — but **Anthropic's
acceptance of nullable unions was never established**, and this is the exact class of
subset mismatch that once caused *every intelligence call this platform ever made* to
fail (`controlPlaneArch/intelligence.js:182-205`).

*Method:* the candidate schema derived **mechanically** from the live
`ANALYSIS_SCHEMA` — nothing hand-written. Real calls to `claude-haiku-4-5-20251001`.

*Result:*

- Anthropic **ACCEPTED** the all-ten-required / six-nullable schema
  (`stop_reason: end_turn`, 568 in / 165 out).
- The model returned genuine `null` for the three fields it had no basis for
  (`correlatedSystems`, `recommendedOperationId`, `escalationRequested`).
- The severity returned was a real member of the production enum.
- **The existing `parseIntelligenceOutput` accepted the nullable output unchanged**
  — `null → []`, `null → null`, `null → false` — with no parser weakening. The two
  fields that refuse null (`summary`, `severity`) are already required.

**The canonical provider-neutral Observer schema is viable on both providers.**
Phase 11 is unblocked on its hardest question.

*Cost:* three small Haiku calls (~1.6k input, ~0.5k output tokens total). No other
paid call was made.

**A correction to my own method:** the first two probes used a fabricated severity
enum instead of the real one, which invalidated the parser half of that run. I found
it, corrected the probe to derive from the live schema, and re-ran. The result above
is from the corrected run.

---

## 5. Routing state and final effective routes

**Active routing revision: NONE. Bootstrap is effective.**

Revision **seq 1 exists as a `draft`** with 5 rules mirroring current behaviour. It is
a draft on purpose: the `intelligence_routing_active_shape` CHECK **refused a
system-authored activation** because activation requires a named activating account.
That constraint firing on its first real use is the "arming is expensive, halting is
cheap" rule working — a routing activation is a root decision, not a seed script.

| Route | Provider | Model | Source |
|---|---|---|---|
| `translation.recipe` | anthropic | `claude-opus-5` | bootstrap |
| `translation.structure` | anthropic | `claude-opus-5` | bootstrap |
| `translation.framing` | anthropic | `claude-opus-5` | bootstrap |
| `translation.overrides` | anthropic | `claude-opus-5` | bootstrap |
| `aesthetic_naming.name` | anthropic | `claude-haiku-4-5-20251001` | bootstrap |
| `observability.fast` | anthropic | `claude-haiku-4-5-20251001` | bootstrap |
| `observability.reasoning` | anthropic | `claude-opus-5` | bootstrap |
| `observability.critical` | anthropic | `claude-opus-5` | bootstrap |

**Identical to pre-programme behaviour.** The target split
(translation + naming → OpenAI, observability → Anthropic) is **not** in effect and
cannot be: no OpenAI model is registered, so `validateRevision` refuses any revision
naming that provider. Asserted by test.

Pricing revisions: **0**. Prices are `LIVE PROOF REQUIRED` at rollout and were
deliberately not invented, so every attempt would currently value as
`unpriced_pending` — usage captured, cost explicitly unknown, never zero.

---

## 6. Behavioural changes that reached production code

Only one, and it was certified on its own (Phase 3).

**Retry ownership moved from the SDK to the Core.** Previously
`new Anthropic({ apiKey })` inherited `maxRetries: 2` and a 10-minute per-attempt
timeout, and it retried 408/409/429, every 5xx, **and connection timeouts** — so a
request that reached the provider, was generated, and was billed, but whose response
Rora never read, was silently sent again, twice. Worst case for one planner call was
roughly thirty minutes of wall clock and three billed generations, none recorded.

Now: the SDK retries nothing; the Core retries **only what it can prove was
unbilled**, and never repeats a timeout. Deadlines are per route, all far under the
inherited 600s, with naming at 10s so it fails inside its caller's 12s abort.

This is a deliberate **reduction** in retry coverage. It is the correct trade — an
unbilled 429 is cheap to repeat and a possibly-billed timeout is not Rora's to pay
twice — but it is a real change and is named here rather than buried.

Everything else is additive or behaviour-preserving. Phase 2 proved byte-identical
request bodies for all three call shapes, and the façade deliberately re-collapses the
sharper error taxonomy onto the old six codes so no user-facing response changed.

---

## 7. Not done, and why

**Nothing is deployed.** The branch is unpushed; production runs the previous code.
The applied migration is inert until it does — the new tables have no writer in the
deployed build. That is a safe intermediate state, not an oversight, but it means
**the ledger is empty and will stay empty until deploy**.

| Item | Blocker |
|---|---|
| Phases 8–10 (OpenAI activation) | **No `OPENAI_API_KEY` in this environment.** You confirmed a key exists on standard terms; it is not present here. |
| Phase 7 closure | Same. The mocked half is green; nothing has spoken to the provider. |
| `openai` SDK dependency | Deliberately **not** installed. An uncertifiable dependency does not belong in a production manifest. |
| Model IDs and prices | `LIVE PROOF REQUIRED`. Inventing them would make a guess enforceable by capability preflight as fact. |
| Phase 11 (Observer migration) | Not attempted. Its live proof passed (§4), but it changes a runtime that makes automatic unattended paid calls, and I would not rush it at the end of a session. |
| Phase 6 portal UI | Backend only. It needs a time-range control, a series view and a currency formatter that do not exist in that app, and I cannot visually verify a UI here. |
| Phase 12–13 | Depend on the above. |

---

## 8. Defects found during implementation

Three, all found by gates rather than by review:

1. **`IntelligenceError` silently dropped `billingState`.** The constructor did not
   accept it, so `shouldRetry` saw `undefined` and never retried anything — a
   provably-unbilled 5xx was being abandoned. Caught by the Phase 3 gate. Fixed.
2. **The isolation suite's own greps had three false positives** — `"openai"` as a
   provider *id* read as an SDK import, and `new Map()` read as a provider client.
   Tightened to match import forms only, then re-verified to still catch real
   violations.
3. **My routing seed was refused by my own CHECK** for lacking a named activating
   account (§5). The constraint was right; the seed was wrong.

Each gate was also verified to *have teeth* — an injected SDK import outside
`adapters/`, an injected client without an explicit `maxRetries`, a single text part
sent as an array instead of a bare string, and a dropped `/haiku/i` fallback are all
caught, and the suites go green again when reverted.

---

## 9. Parked defects — recorded, not absorbed

Unchanged from the plan, and still **not** fixed here:

1. **`recipeHint` is validated after the destructive reroll discard**
   (`translationRoutes.js:356-360` vs `:336-349`). A bad hint destroys the user's
   existing Verse and returns 400 with nothing created and no compensation.
   **Recommended urgent** — it destroys user data and the fix is moving four lines.
2. **Rate-limit scope.** The generate route's wrapper returns `next()` when no user id
   is present (`translationRoutes.js:94`, defensive since `requireAuth` precedes it at
   `:272`); the keyed limiter counts **per process** when Redis is unset or
   unreachable — a documented anti-bypass choice, not a defect — so the "10/user/hour"
   cap is effectively 10 × replicas.
3. **Two dead Observer knobs**: `maxConcurrentAnalyses` and `anomalyCooldownMs` are
   configurable and never read.

---

## 10. What the operator needs to do next

In order:

1. **Review and push the branch**, then deploy. Until then the ledger stays empty.
2. **Provision `OPENAI_API_KEY`** in the backend service, then `npm i openai` and run
   `node tests/openaiAdapter.contract.mjs` plus the four live proofs in §7 of the plan.
3. **Register the chosen OpenAI models** in `registry/models.mjs` with provenance, and
   add a pricing revision — until a pricing revision is active every attempt values as
   `unpriced_pending`.
4. **Activate routing revision seq 1** through the root-gated flow, which supplies the
   named activating account the CHECK requires. This changes nothing (it mirrors the
   bootstrap) and proves the activation path before it matters.
5. **Prove image-URL reachability** from OpenAI before Phase 8; the base64 contingency
   from a fixed internal origin is designed but unbuilt.

Emergency rollback needs no deploy: `RORA_INTELLIGENCE_ROUTE_OVERRIDE=anthropic`
forces every workload back, independent of the database.

---

## 11. Third-provider pressure test

Unchanged and now structurally enforced rather than asserted. Adding provider #3
requires a new adapter file, one registry entry, model + capability entries, pricing
rows, and an adapter contract fixture. `tests/intelligenceIsolation.mjs` proves the
planner, naming business rules, Observer escalation, Admin aggregation and public API
shapes cannot be dragged in — and, per amendment A, that **no adapter can hide SDK
retry behaviour**, because every adapter must write its retry count down and declare
it to the Core.

The OpenAI adapter is the first real test of that contract: it was written without
touching a single consumer file.

---

`IMPLEMENTATION PARTIAL — PHASES 1-6 CLOSED GREEN, 7 PARTIAL, 8-13 BLOCKED ON OPERATOR CREDENTIAL AND DEPLOY`


---

# PART TWO — completion after the credential arrived

## 12. Final phase status

| Phase | Status | Gate |
|---|---|---|
| 1 · Contracts + registries | **CLOSED** | isolation 12/12 |
| 2 · Anthropic extraction | **CLOSED** | byte-equivalence 15/15 |
| 3 · Retry + deadline ownership | **CLOSED** | execution 10/10 |
| 4 · Ledger + durability + valuations | **CLOSED** | ledger 14/14 + live proof |
| 5 · Routing authority | **CLOSED** | routing 14/14 |
| 6 · Admin economics + health | **CLOSED (backend)** | admin 11/11 |
| 7 · OpenAI adapter | **CLOSED** | mapping 14/14 + **live schema proof** |
| 8 · Naming → Core, OpenAI proven | **CLOSED** | naming 12/12 + **2 live proofs** |
| 9 · Translation → Core + bake-off | **CLOSED** | **paid evaluation, both providers** |
| 10 · Target routing prepared | **CLOSED as a draft** | operator activation by design |
| 11 · Observer → Core | **CLOSED** | portability 10/10 + live analysis |
| 12 · Stale-truth cleanup | **CLOSED** | 4 false claims removed |
| 13 · Certification | **CLOSED** | certification 10/10 |

**345 node checks across 17 suites + 107 vitest across 3 files. Zero failures.**
The original 227-check baseline is intact; 118 checks are new.

## 13. Commits (13, on `main`)

`39eef990` P1 · `b4b2e99c` P2 · `f4be2f28` P3 · `6e090358` P4 · `83b9bf21` P5 ·
`ca12e25e` P6 · `242f9143` report · `a038926c` P7 · `db955e08` P8 · `633b0f5b` P9 ·
`c73ce908` P11 · `0163cef9` P12–13.

## 14. Live proofs performed

Every provider-shape gate was **run**, not reasoned about — because this
repository has three recorded incidents where an assumed structured-output
subset was wrong in production, and one made *every* intelligence call the
architecture ever issued fail while the contract tests stayed green.

| Proof | Result |
|---|---|
| Observer schema on Anthropic | **Accepted** — all 10 required, 6 nullable; parser unchanged |
| Observer schema on OpenAI | **Accepted** — strict mode passes |
| All 4 translation schemas on OpenAI | **Accepted**, including the nested `anyOf` override schema |
| Naming schema + vision on OpenAI | **Accepted**, `minItems: 1` intact |
| `store: false` | **Accepted** on every call |
| Image-URL reachability | **Fetched** from both hosts in use — `images.pexels.com` (3,358 rows) and a **public** Supabase bucket (6). Base64 contingency not needed |
| Naming end-to-end on OpenAI | Valid result **and** a ledger row: 504in/303out |
| Observer end-to-end via Core | `completed`, non-executable, ledgered as `observability.fast` |

## 15. The bake-off (Phase 9)

Real planner, real schemas, curated corpus, no production writes.

| Config | Accepted | Calls | Tokens | p50 |
|---|---|---|---|---|
| Anthropic | 3/3 | 12 | 26,922 in / 1,715 out | 15.6 s |
| OpenAI | 3/3 | 14 | 18,151 in / 2,758 out | 20.6 s |

Identical recipe classification on all three briefs.

**Model-to-task tiering, tested separately** — agreement with what ships today:

| Tier | Agreement | Tokens | Latency |
|---|---|---|---|
| Anthropic DEEP (today) | 6/6 | 4,996 in | 4.5 s |
| Anthropic FAST (proposed) | **5/6** | 3,751 in | 2.5 s |
| OpenAI FAST (proposed) | **4/6** | 2,697 in | 1.7 s |

**Verdict: do not move `translation.recipe` to the fast tier.** It is ~25%
cheaper and roughly twice as fast, but it does not reliably reproduce today's
classification, and recipe choice decides the entire Verse. Six briefs is weak
evidence either way — which is the finding: this needs a real corpus and a
quality judgement, not a token count.

Consequently **the bootstrap preserves today's models**, and the task-matched
tiers take effect only on activation. Cheaper is a proposal, not a default.

## 16. Final routing state

**Active revision: NONE. Bootstrap effective. All eight routes on Anthropic**,
unchanged from before this programme.

Two revisions exist as **drafts**: seq 1 (mirrors current behaviour) and seq 2
(the brief's target — translation + naming to OpenAI, observability Anthropic,
with `translation.recipe` deliberately kept at DEEP per §15). Neither is active
because `intelligence_routing_active_shape` requires a **named activating
account**, and attributing an activation to someone who did not make the
decision would defeat the control.

**Ledger holds 65 real attempts** from the live proofs and bake-off — 63 billed,
2 provably unbilled, **0 accounting gaps**. All 63 sit at `unpriced_pending`:
usage captured, cost explicitly unknown, never zero, because no pricing revision
exists yet.

## 17. Defects found — all by gates, none by review

1. **`IntelligenceError` silently dropped `billingState`** → retry never fired; a provably-unbilled 5xx was abandoned.
2. **`invoke()` dropped accounting when no run was supplied** → naming's entire spend was discarded. Found by a *live* call; every mock supplied a run out of habit.
3. **Opening a run violated the live attempt-shape CHECK.**
4. **`resolveRoute` ignored a rule's `model_policy_key`** → the column that lets an operator retier one route did nothing, and it invalidated my first tier comparison.
5. **Routing the planner through the Core silently retiered `translation.recipe`** Opus→Haiku. Caught by byte-equivalence.
6. **A vendor literal leaked back into the naming service** via my own fallback default. Caught by isolation.
7. **A `ReferenceError` on a live Admin contract endpoint**, from deleting `PROVIDER_ENV_VAR` while leaving two references. Caught by certification, minutes after it was written.

Four of my own test assertions were also wrong — matching explanatory comments
rather than code, or asserting a superseded shape. Each was corrected to test
the guarantee rather than the wording.

## 18. What remains

**Operator-held, all deliberate:**

1. **Push and deploy.** Nothing is deployed; the applied tables have no writer in the running build.
2. **Activate a routing revision** through the root-gated flow to move off Anthropic. Seq 2 is prepared and validates clean.
3. **Add a pricing revision.** Until one exists every attempt values `unpriced_pending` — usage is captured, cost is not.
4. **Portal UI** for the economics endpoints (backend only today; it needs a time-range control, a series view and a currency formatter the app lacks).

**Parked, unchanged:** the `recipeHint`-after-discard defect (**still recommended
urgent** — it destroys user data and the fix is moving four lines), rate-limit
per-process counting, two dead Observer knobs, and `observerContract.js`'s own
stale `phase2Status`.

Emergency rollback needs no deploy: `RORA_INTELLIGENCE_ROUTE_OVERRIDE=anthropic`
forces every workload back, independent of the database.

---

`ALL 13 PHASES CLOSED GREEN — NOT DEPLOYED, ROUTES UNCHANGED, ACTIVATION OPERATOR-HELD`
