# Rora Intelligence Core — Implementation and Closure Report

**Date:** 2026-09-04
**Branch:** `feat/intelligence-core` (7 commits, not pushed)
**Plan:** [`opus-implementation-plan.md`](./opus-implementation-plan.md) · amendments A–D from `docs/parkingLot.md`
**Verdict:** `PHASES_1-6_CLOSED_GREEN` · `PHASE_7_PARTIAL` · `PHASES_8-13_BLOCKED`

**Production impact so far: one additive migration and zero behavioural change to
what users receive.** Every effective provider route is exactly what it was
before this programme began.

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
