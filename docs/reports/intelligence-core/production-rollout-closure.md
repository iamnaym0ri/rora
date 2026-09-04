# Rora Intelligence Core — State of the System

**Date:** 2026-09-04
**Deployed SHA:** `330ce3b79aeb` (matches local HEAD)
**Supersedes:** the rollout-closure draft of the same day
**Companions:** [`opus-implementation-plan.md`](./opus-implementation-plan.md) ·
[`opus-verification-matrix.md`](./opus-verification-matrix.md) ·
[`implementation-closure-report.md`](./implementation-closure-report.md)

**Verdict:** `INTELLIGENCE_CORE_PRODUCTION_GREEN` · `STABLE_CHECKPOINT_READY_FOR_PLATFORM_RECON`

> **Carve-out.** One path is untested in production: the **root-gated mutation
> ladder has never been executed end to end**. `privileged_ops_runs` holds zero
> intelligence rows. Both routing activations were performed by direct SQL at
> operator instruction, in development mode, before any control existed to use
> instead. The controls are built, deployed and proven to *refuse* correctly;
> they have never been proven to *succeed*. §9 states exactly what that leaves
> at risk and what closes it.

---

## 1. What this system is

Rora spends provider tokens in three places: Self-Verse translation, aesthetic
naming, and Observer interpretation. Before this work, all three reached one
Anthropic-shaped function that owned an Anthropic client, Anthropic content
blocks, Claude-name-based effort inference and a single Anthropic credential
check. Provider choice was not configuration; it was code.

The Intelligence Core is a sibling backend domain — `backend-logic/intelligenceArch/`
— that owns a normalized invocation contract, a frozen workload vocabulary,
provider/model/capability registries, versioned routing policy, provider
adapters, an append-only run/attempt ledger with separate valuation history, and
provider health truth.

Today `translation → OpenAI`, `aesthetic_naming → OpenAI`, `observability →
Anthropic` is **a row in a database**, changeable without a deploy.

## 2. Effective production routing

Active revision **seq 2**, source `policy`.

| Route | Provider | Model | Tier |
|---|---|---|---|
| `translation.recipe` | openai | `gpt-5.5-2026-04-23` | deep |
| `translation.structure` | openai | `gpt-5.5-2026-04-23` | deep |
| `translation.overrides` | openai | `gpt-5.5-2026-04-23` | deep |
| `translation.framing` | openai | `gpt-5.5-2026-04-23` | deep |
| `aesthetic_naming.name` | openai | `gpt-5.4-nano-2026-03-17` | fast |
| `observability.fast` | anthropic | `claude-haiku-4-5-20251001` | fast |
| `observability.reasoning` | anthropic | `claude-sonnet-5` | balanced |
| `observability.critical` | anthropic | `claude-opus-5` | deep |

`translation.recipe` is deliberately held at the **deep** tier. The bake-off
found the fast tier agreed with shipped classification only **5/6** (Anthropic)
and **4/6** (OpenAI), and recipe choice decides the entire Verse. Cheaper is a
proposal that failed its evidence test, not a default.

## 3. Architecture

```
intelligenceArch/
  index.mjs            public entry — consumers import this and nothing deeper
  invoke.mjs           THE boundary: validate → route → preflight → execute → account
  execute.mjs          bounded execution; returns the ATTEMPT LIST, not just a result
  contract/            workloads · content · invocation · result · errors · usage
  registry/            providers · models · capabilities   (checked-in identity)
  policy/              routingPolicy · modelPolicy · executionPolicy · attemptFetch
                       policyMutations   (root-gated effects)
  adapters/            anthropicAdapter · openaiAdapter    (ONLY SDK importers)
  accounting/          ledger · ledgerModel · pricing · gaps
  health/              intelligenceHealth
  adminReadModel.mjs   bounded Admin reads, three-state
```

Five load-bearing decisions:

**The ledger's unit is the physical attempt.** The old seam inherited
`maxRetries: 2` from its SDK, so one logical call was up to three billable HTTP
requests and nothing recorded the other two. A row per logical call would have
undercounted spend by up to 3×, worst exactly during provider degradation.

**Immutability is a GRANT.** `intelligence_calls` and
`intelligence_call_valuations` hold `SELECT, INSERT` and nothing else. A price
correction physically cannot rewrite what a call used. That is why valuations
are a separate table rather than columns.

**Retry is Rora's, and never repeats a possibly-billed attempt.** The SDK now
retries nothing. The Core retries only what it can prove was unbilled, and never
a timeout after submission — which is precisely what the SDK used to retry.

**Unknown cost is never zero**, at the contract *and* in SQL:
`CHECK (amount IS NULL OR amount > 0 OR pricing_status = 'unbilled')`.

**One routing authority.** `intelligenceArch` alone answers "which provider
serves this workload". `controlPlaneArch/intelligence.js` keeps the Observer
domain contract and lost its vendor literal.

## 4. Economics

**96 attempts · $0.90958795 · 92 priced · 4 unpriced · 2 indeterminate · 0 accounting gaps.**

| Workload | Provider | Model | Attempts | Spend |
|---|---|---|---:|---:|
| translation | openai | gpt-5.5 | 24 | $0.30026 |
| translation | anthropic | claude-opus-5 | 18 | $0.21897 |
| observability | anthropic | claude-opus-5 | 3 | $0.29064 |
| observability | anthropic | claude-sonnet-5 | 2 | $0.04417 |
| observability | anthropic | claude-haiku-4-5 | 9 | $0.03103 |
| translation | anthropic | claude-haiku-4-5 | 18 | $0.02150 |
| translation | openai | gpt-5.4-nano | 12 | $0.00223 |
| aesthetic_naming | openai | gpt-5.4-nano | 4 | $0.00080 |
| aesthetic_naming | anthropic | claude-haiku-4-5 | 6 | $0 (unbilled) |

Worth noting for capacity planning: **three Observer `critical` calls cost more
than twenty-four translation calls.** Observer runs unattended every five
minutes on newly confirmed anomalies, and its critical tier is Opus with a 5k
output ceiling. That is the single most expensive line per call in the system.

**Reliability (30d):** 85 ok · 3 incomplete · 8 failed · 0 refused · 0 malformed.
p50 **3.1 s**, p95 **31 s** — the tail is the framing call, which writes prose
with a 16k budget. **86 known_usage, 8 known_unbilled, 0 possibly_processed.**

**Runs:** 88 total, 77 accepted.
**Valuations:** 178 rows across 96 calls; **76 calls carry more than one**,
which is the repricing history working — usage untouched.

## 5. Data plane

| Table | Cols | Rows | Grants |
|---|---:|---:|---|
| `intelligence_runs` | 15 | 88 | SELECT, INSERT, UPDATE |
| `intelligence_calls` | 32 | 96 | **SELECT, INSERT only** |
| `intelligence_call_valuations` | 11 | 178 | **SELECT, INSERT only** |
| `intelligence_pricing_revisions` | 11 | 1 | SELECT, INSERT, UPDATE |
| `intelligence_pricing_rates` | 7 | 24 | full |
| `intelligence_routing_revisions` | 11 | 2 | SELECT, INSERT, UPDATE |
| `intelligence_routing_rules` | 7 | 16 | full |
| `intelligence_accounting_gaps` | 10 | **0** | **SELECT, INSERT only** |

RLS enabled with zero policies on all eight; `anon` and `authenticated` hold
nothing. Two migrations, both applied:
`2026-09-04_intelligence_core_ledger.sql` and
`2026-09-04_intelligence_privileged_activation.sql`.

**Durability guarantee, stated exactly:** best-effort with observable gaps. An
attempt is durably recorded if PostgreSQL is reachable at call time, or becomes
reachable before the process exits without the buffer overflowing. Rora does not
claim at-least-once. Gaps are currently **zero**.

## 6. Registered models

| Provider | Model | Vision | Provenance |
|---|---|---|---|
| anthropic | `claude-opus-5` | no | repo default, in production use |
| anthropic | `claude-sonnet-5` | no | production use via env overrides |
| anthropic | `claude-haiku-4-5-20251001` | yes | naming default; effort-400 proven |
| openai | `gpt-5.4-nano-2026-03-17` | yes | live proof 2026-09-04, all six schemas |
| openai | `gpt-5.4-mini-2026-03-17` | yes | live proof 2026-09-04, all six schemas |
| openai | `gpt-5.5-2026-04-23` | yes | live proof 2026-09-04, all six schemas |

Every OpenAI id is a **dated snapshot**, so an upstream reassignment of a
floating alias cannot silently change what Rora runs. `claude-sonnet-5` is
marked `vision: false` because no Rora call has ever sent it an image —
preflight refusing a route it has never served is the safe direction.

**Bounded execution:** naming 10 s (inside its caller's 12 s abort), translation
90 s except framing at 180 s, observability 60/120/180 s. The previous effective
bound was the SDK's inherited 10 minutes per attempt, three attempts deep.

## 7. Live proofs performed

| Proof | Result |
|---|---|
| Observer schema on Anthropic | required-nullable accepted; parser unchanged |
| Observer schema on OpenAI | strict mode accepted |
| All four translation schemas on OpenAI | accepted, incl. the nested `anyOf` |
| Naming schema + vision on OpenAI | accepted, `minItems: 1` intact |
| `store: false` | accepted on every call |
| Image URL reachability | fetched from both hosts in use; base64 contingency **not needed** |
| Translation end to end | 4-call plan and a 6-call retry path, all `rev=2`, all priced |
| Naming end to end | production endpoint, `rev=2`, priced $0.00032235 |
| Observer end to end | completed, non-executable preserved, ledgered |
| Rollback | an active revision stood down; bootstrap resumed immediately |

`routing_revision = 2` on live ledger rows is the conclusive evidence the
deployed build reads policy rather than inferring it.

## 8. Admin surface

Five views on one screen — Economics, Reliability, Routing, Provider Health,
Accounting — matching the existing observability pattern. Reads gated by
`view_intelligence_economics` (admin; root inherits) and aggregate-only: no
per-user identity is exposed anywhere.

The screen's discipline is that it must not lie. An empty window reads
`not_applicable`, never "$0". A total excluding unpriced attempts is labelled a
**FLOOR** with the excluded counts beside it. A sub-cent cost renders `<$0.01`
rather than rounding to $0.00.

**Portal shell is now static**: the page never scrolls, the option rail and
content container scroll independently, the rail's identity stays pinned and
panel titles stick. Verified across four screens at two widths.

## 9. Authorization — the carve-out

**Built and deployed.** Four mutations on the same ladder as automation policy
activation: `assertCan` → typed acknowledgement + reason →
execution intent / step-up → `opsRunLedger.startRun` **before** the effect →
audit → complete/fail.

| Route | Tier | Typed ack | Intent |
|---|---|---|---|
| `routing/:seq/activate` | root | ACTIVATE ROUTING | yes |
| `routing/rollback` | **mod** | HALT ROUTING | **no** |
| `pricing/:seq/activate` | root | ACTIVATE PRICING | yes |
| `revalue` | root | REVALUE CALLS | yes |

Halting is cheap by design: an emergency stop nobody can reach is not one.

**Proven:** the routes are live and refuse correctly — 401 unauthenticated on
reads, 403 CSRF on writes, 404 for any path not enumerated in the allowlist.
Root sees the controls; an admin sees economics and effective routing and not the
controls, gated by permission rather than hidden by a route. The activation
write was executed against the real FK and CHECK in a rolled-back transaction
and succeeds: `req.privilegedActor.id` is the `privileged_accounts` UUID the
column expects.

**Not proven:** the composition. No mutation has run through the full HTTP path
in production, and `privileged_ops_runs` holds zero intelligence rows.

**What that risks:** relying on the halt control during an incident having never
run it. Each component is individually verified and the ladder is copied
verbatim from a route that runs in production today, so the residual risk is a
wiring mistake rather than a design gap — but it is untested, and an incident is
the worst moment to discover one.

**What closes it:** in the portal, halt to bootstrap, then preview-and-arm
revision 2. Two minutes; writes the two missing runs.

## 10. Defects found and fixed

Twelve, each either costing money or losing truth:

1. **Deployed model overrides ignored** — every Self-Verse generation ran on Opus 5 instead of the operator's Haiku/Sonnet mix. My bootstrap mirrored the *code* defaults; production's answer came from the environment.
2. **Same defect, Observer tiers** — `observability.reasoning` resolved to Opus instead of Sonnet.
3. **Truncated calls valued NULL** — a billed 6,497/3,000 truncation recorded `indeterminate`; real spend left the totals.
4. **OpenAI cached input double-counted** — `cached_tokens` is a subset of `input_tokens`, so every cached token was billed twice.
5. **A zero-token dimension blocked pricing** — 27 fully-reported calls stranded at `usage_incomplete`.
6. **Unknown service tier fell back to standard rates** — priority is 2×, batch 0.5×, so it misprices in both directions.
7. **`resolveRoute` ignored a rule's `model_policy_key`** — the column that lets an operator retier one route did nothing.
8. **Override calls ledgered as `structure`** — the exact collapse the recon flagged, surviving in the façade.
9. **Read endpoints were never reachable** — the portal allowlist is an explicit enumeration and `/control-plane/intelligence/*` was absent; the entire Admin API would have failed against a real backend.
10. **Activation named the wrong authority** — the CHECK demanded a Rora user id, but activation is privileged and the root account has no linked user, so the only account permitted to activate could not satisfy the constraint recording who did.
11. **The routing view crashed the whole portal** on a malformed payload.
12. **`IntelligenceError` silently dropped `billingState`** — retry never fired; a provably-unbilled 5xx was abandoned.

Plus four UI defects found by looking at renders rather than assertions, and
**two leaks of my own test harness into production**: the naming suite called
Anthropic with a fake key and wrote failures to the production ledger. The first
fix was defeated by dotenv restoring credentials; the second by an activated
routing policy outranking the env override it relied on. The guard that holds is
the absence of a credential applied after imports — verified 96 → 96 rows across
the whole suite.

**The pattern worth keeping:** almost none of these were found by reading code.
They were found by comparing against the deployed environment, by looking at
rendered pixels, and by running real calls. Three separate times a guarantee
that depended on configuration was defeated when the configuration changed.

## 11. Verification

**383 backend checks across 19 suites · 107 vitest across 3 files · 29 browser
checks in real Chromium. Zero failures.** The suites write nothing to production.

Suites: isolation · anthropicAdapter · openaiAdapter · execution · ledger ·
pricing · routing · mutations · admin · aestheticNaming · observerPortability ·
certification, plus the pre-existing 227-check translation and control-plane
baseline, unchanged.

The certification suite runs the third-provider pressure test as an
**experiment**: it builds a complete third adapter from the public contract,
routes a real invocation to it, confirms the attempt is accounted by the same
path, then proves no consumer file mentions it. Adding provider #3 needs an
adapter, registry and pricing entries, and tests. Nothing else.

## 12. Open items

**Operator-held:**
1. One root activation through the portal (§9) — closes the carve-out.
2. Reset the ledger as planned; six rows are artifacts (four from the test leak, two pre-fix `indeterminate` truncations frozen in an append-only table).
3. `VALIDATE` the two activation CHECKs once the SQL-era rows are gone.

**Parked, unrelated, unchanged:**
- **`recipeHint` is validated *after* the destructive reroll discard** — a bad hint destroys a user's Verse and returns 400 with nothing created. **Still recommended urgent**; the fix is moving four lines.
- Rate limiting counts per process when Redis is unset or unreachable.
- Two dead Observer knobs: `maxConcurrentAnalyses`, `anomalyCooldownMs`.
- `observerContract.js` carries its own stale `phase2Status`.

**Worth watching:** Observer critical-tier cost (§4), and p95 latency of 31 s on
the framing call.

---

`INTELLIGENCE_CORE_PRODUCTION_GREEN`
`STABLE_CHECKPOINT_READY_FOR_PLATFORM_RECON`

Checkpoint: deployed SHA `330ce3b79aeb`, routing revision **seq 2**, pricing
revision **seq 1**, zero accounting gaps. The carve-out in §9 stands: the
authorization ladder is deployed and proven to refuse, and has never been proven
to succeed.
