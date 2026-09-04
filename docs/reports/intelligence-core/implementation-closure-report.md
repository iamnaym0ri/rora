# Rora Intelligence Core — Implementation and Closure Report

**Date:** 2026-09-04
**Branch:** `main` (14 commits, not pushed)
**Plan:** [`opus-implementation-plan.md`](./opus-implementation-plan.md) · amendments A–D from `docs/parkingLot.md`
**Verification:** [`opus-verification-matrix.md`](./opus-verification-matrix.md)

**Verdict:** `ALL_13_PHASES_CLOSED_GREEN` · not deployed · routes unchanged · activation operator-held

**Production impact: one additive migration and zero change to what users
receive.** Every effective provider route is exactly what it was before this
programme began — Anthropic on all eight — because activating a different one is
a root decision the database enforces, not something a build performs.

---

## 1. Phase status

| Phase | Status | Gate |
|---|---|---|
| 1 · Contracts + registries | **CLOSED** | isolation 12/12 |
| 2 · Anthropic adapter extraction | **CLOSED** | byte-equivalence 15/15, baseline 227/227 |
| 3 · Retry + deadline ownership | **CLOSED** | execution 10/10 |
| 4 · Ledger, durability, valuations | **CLOSED** | ledger 14/14 + live production proof |
| 5 · Routing authority | **CLOSED** | routing 14/14 |
| 6 · Admin economics + health | **CLOSED (backend only)** | admin 11/11, privilege routes 103/103 |
| 7 · OpenAI adapter | **CLOSED** | mapping 14/14 + live schema proof |
| 8 · Naming → Core, OpenAI proven | **CLOSED** | naming 12/12 + 2 live proofs |
| 9 · Translation → Core + bake-off | **CLOSED** | paid evaluation, both providers |
| 10 · Target routing prepared | **CLOSED as a draft** | operator activation by design |
| 11 · Observer → Core | **CLOSED** | portability 10/10 + live analysis |
| 12 · Stale-truth cleanup | **CLOSED** | 4 false claims removed |
| 13 · Certification | **CLOSED** | certification 10/10 |

**345 node checks across 17 suites, plus 107 vitest across 3 files. Zero
failures.** The pre-existing 227-check baseline is intact; 118 checks are new.

---

## 2. Commits

Fourteen, on `main`, branched from `21b5b93e`:

`39eef990` P1 contracts · `b4b2e99c` P2 extraction · `f4be2f28` P3 retry/deadline ·
`6e090358` P4 ledger · `83b9bf21` P5 routing · `ca12e25e` P6 admin ·
`242f9143` interim report · `a038926c` P7 OpenAI · `db955e08` P8 naming ·
`633b0f5b` P9 bake-off · `c73ce908` P11 observer · `0163cef9` P12–13 ·
`c698a217` + this — closure report.

**Not pushed and not deployed** — see §8.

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

## 4. Live proofs performed

Every provider-shape gate was **run**, not reasoned about. This repository has
three recorded incidents where an assumed structured-output subset was wrong in
production, and one of them made *every* intelligence call the architecture ever
issued fail while the contract tests stayed green.

| Proof | Result |
|---|---|
| Observer schema on Anthropic | **Accepted** — all 10 required, 6 nullable; parser unchanged |
| Observer schema on OpenAI | **Accepted** — strict mode passes |
| All 4 translation schemas on OpenAI | **Accepted**, including the nested `anyOf` override schema |
| Naming schema + vision on OpenAI | **Accepted**, `minItems: 1` intact |
| `store: false` | **Accepted** on every call |
| Image-URL reachability | **Fetched** from both hosts in use — `images.pexels.com` (3,358 rows) and a **public** Supabase bucket (6). Base64 contingency not needed |
| Naming end-to-end on OpenAI | Valid result **and** a ledger row: 504 in / 303 out |
| Observer end-to-end via the Core | `completed`, non-executable, ledgered as `observability.fast` |

The Observer proof is the one that mattered most: OpenAI strict mode requires
every property in `required`, the schema had 4 of 10, and Anthropic's acceptance
of nullable unions was unestablished. The candidate was derived **mechanically**
from the live schema — nothing hand-written — and both providers accepted it.
`parseIntelligenceOutput` already null-coalesced all six optional fields, so
explicit null behaves exactly as absent and the parser needed no change.

*A correction to my own method:* the first probe used a fabricated severity enum,
invalidating its parser half. I found it, re-derived from the live schema, and
re-ran. The result above is the corrected run.

---

## 5. The bake-off (Phase 9)

Real planner, real schemas, curated corpus, no production writes — the planner
stops at a validated plan and never creates a Verse.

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
evidence in either direction — which is itself the finding: this needs a real
corpus and a quality judgement, not a token count.

Consequently the **bootstrap preserves today's models**, and the task-matched
tiers take effect only on activation. Cheaper is a proposal, not a default.

---

## 6. Behavioural changes that reached production code

Two, each certified on its own phase. Everything else is additive or
behaviour-preserving — Phase 2 proved byte-identical request bodies for all three
call shapes, and the bootstrap policy keeps every model exactly as it was.

### 6a. Retry ownership moved from the SDK to the Core (Phase 3) Previously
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

### 6b. The Observer deduplicates before spending (Phase 11)

The provider call used to precede the deduplicating upsert, so a repeated
fingerprint paid for a fresh analysis, had that row silently discarded by
`ignoreDuplicates`, and was handed the previous row relabelled `cached`. The
cache sat downstream of the money: it could never save a call, only throw away
one already paid for — and because a `cached` status also skips recommendation
creation and breaks the escalation loop, a duplicate both **paid and degraded**.

The lookup now runs first. A cache hit reports `providerCalled: false` so it does
not consume a per-tier budget, and a cache-read failure analyses rather than
failing the sweep. This changes what a duplicate anomaly costs — from a full
paid analysis to nothing — which is the intended fix, but it is a behaviour
change and belongs on this list.

The façade also deliberately re-collapses the sharper error taxonomy back onto
the old six codes, so no user-facing response changed while consumers were being
migrated.

---

---

## 7. Final routing state

**Active revision: NONE. Bootstrap effective. All eight routes on Anthropic**,
unchanged from before this programme.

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

Two revisions exist as **drafts**: seq 1 mirrors current behaviour, seq 2 is the
brief's target — translation and naming to OpenAI, observability on Anthropic,
with `translation.recipe` deliberately kept at DEEP per §5. Neither is active
because `intelligence_routing_active_shape` requires a **named activating
account**, and attributing an activation to someone who did not make the
decision would defeat the control it exists to provide.

**The ledger holds 65 real attempts** from the live proofs and bake-off — 63
billed, 2 provably unbilled, **0 accounting gaps**. All 63 sit at
`unpriced_pending`: usage captured, cost explicitly unknown, never zero, because
no pricing revision exists yet.

| Workload | Provider | Model | Attempts |
|---|---|---|---:|
| translation | anthropic | `claude-opus-5` | 18 |
| translation | anthropic | `claude-haiku-4-5-20251001` | 18 |
| translation | openai | `gpt-5.5-2026-04-23` | 14 |
| translation | openai | `gpt-5.4-nano-2026-03-17` | 12 |
| aesthetic_naming | anthropic | `claude-haiku-4-5-20251001` | 2 |
| aesthetic_naming | openai | `gpt-5.4-nano-2026-03-17` | 1 |

---

## 8. What remains — all operator-held, all deliberate

1. **Push and deploy.** Nothing is deployed; the applied tables have no writer in
   the running build, so the ledger will not grow until they do.
2. **Activate a routing revision** through the root-gated flow to move off
   Anthropic. Seq 2 is prepared and validates clean.
3. **Add a pricing revision.** Until one exists, every attempt values
   `unpriced_pending` — usage is captured, cost is not.
4. **Portal UI** for the economics endpoints. Backend only today: it needs a
   time-range control, a series view and a currency formatter the app lacks, and
   I could not visually verify a UI in this environment.

Emergency rollback needs no deploy: `RORA_INTELLIGENCE_ROUTE_OVERRIDE=anthropic`
forces every workload back, independent of the database.

---

## 9. Defects found — all by gates, none by review

1. **`IntelligenceError` silently dropped `billingState`** — `shouldRetry` saw
   `undefined`, so a provably-unbilled 5xx was abandoned rather than retried.
2. **`invoke()` dropped accounting when no run was supplied** — naming's entire
   spend was discarded. Found by a *live* call: every test double supplied a run
   out of habit, which is exactly why no mock caught it.
3. **Opening a run violated the live attempt-shape CHECK.** The constraint was
   right; the seed values were wrong.
4. **`resolveRoute` ignored a rule's `model_policy_key`** — the column that lets
   an operator retier one route did nothing, and it silently invalidated my first
   tier comparison.
5. **Routing the planner through the Core silently retiered `translation.recipe`**
   Opus→Haiku. Caught by byte-equivalence.
6. **A vendor literal leaked back into the naming service** through my own
   fallback default. Caught by the isolation suite.
7. **A `ReferenceError` on a live Admin contract endpoint**, from deleting
   `PROVIDER_ENV_VAR` while leaving two references. Caught by the certification
   suite minutes after it was written.

Four of my own assertions were also wrong — matching explanatory comments rather
than code, or pinning a superseded shape. Each was corrected to test the
guarantee rather than the wording.

Every gate was verified to *have teeth*: an injected SDK import outside
`adapters/`, a client without an explicit `maxRetries`, a single text part sent
as an array, and a dropped `/haiku/i` fallback are each caught, and the suites go
green again when reverted.

---

## 10. Parked defects — recorded, not absorbed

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

Also parked: `observerContract.js` carries its own stale `phase2Status` ("no
route authenticates an observer in this phase"), which `RORA_OBSERVER_TOKEN`
disproves. Different subsystem; out of scope here.

---

## 11. Third-provider pressure test

Run as an **experiment**, not an assertion. The certification suite builds a
complete third adapter from the public contract alone, routes a real
consumer-shaped invocation to it through the real executor, confirms its attempts
are accounted by the same path as the first two — then proves no consumer file
mentions it.

Adding provider #3 needs: a new adapter, registry and pricing entries, and an
adapter contract fixture. Nothing else. The planner, translation route, naming
business rules, Observer escalation, the Observer domain contract and every
public API shape are proven untouched by grep, not by convention.

It also pins the invariants that must not erode: **no adapter may hide SDK retry
behaviour** (each declares zero and passes the declared constant, not a literal),
unknown cost is never zero at both the contract and the database, the ledger is
append-only *by grant*, and reasoning tokens stay out of the additive fold.

The OpenAI adapter was the first real test of that contract: it was written
without touching a single consumer file.

---

`ALL 13 PHASES CLOSED GREEN — NOT DEPLOYED, ROUTES UNCHANGED, ACTIVATION OPERATOR-HELD`
