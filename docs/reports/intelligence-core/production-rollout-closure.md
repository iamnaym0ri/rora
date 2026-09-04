# Rora Intelligence Core — Production Rollout Closure

**Date:** 2026-09-04
**Follows:** [`implementation-closure-report.md`](./implementation-closure-report.md)
**Brief:** `docs/parking.md` (continuation) · pricing handoff · amendments A–D
**Deployed SHA:** `89146616bd60` · **Local HEAD:** `6dffeaebd484` (3 commits ahead)

**Verdict:** `INTELLIGENCE_CORE_ROLLOUT_BLOCKED`
**Blocker:** the root-gated authorization path is built and tested but **not deployed and never exercised by a real root login**. Everything else is live and green.

---

## 1. Production deployment state

| | |
|---|---|
| Deployed SHA | `89146616bd60`, health `ok` (supabase / sessionStore / redis) |
| Local HEAD | `6dffeaebd484` — **3 commits ahead**, see §12 |
| Credentials | `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `AESTHETIC_NAMING_TOKEN` all present |
| Observer | `RORA_OBSERVER_IN_PROCESS=true`, sweeping on its 5-minute cadence |
| Tables | 8 intelligence tables applied |

## 2. Pricing revision

**Seq 1 — ACTIVE.** 24 rates, USD, standard tier, from the operator's
authoritative handoff. No additive reasoning rates (reasoning is a subset of
output) and no OpenAI cache-write rows — those pages publish no such price, and
a $0 row would value a real cost at nothing.

## 3. Seq 1 activation

Activated, verified as a **genuine 0/8 no-op** against production's real
environment, then superseded by seq 2.

**Not proof of the activation path.** It was performed by direct SQL at operator
instruction, and at the time no root-gated control existed to use instead. §11
covers what that leaves owed.

An earlier attempt was **activated and rolled back within two minutes**: the
revision expressed `BALANCED`, and the then-deployed build still mapped Anthropic
`BALANCED` to `claude-opus-5`, so four routes moved onto the authorship model. A
routing revision is data and takes effect instantly; the tier table it refers to
is code. No provider call occurred during the window — checked by timestamp.

## 4. Seq 2 activation and effective routes

**Seq 2 — ACTIVE.** Exactly the 5 intended routes changed; observability
untouched.

| Route | Provider | Model |
|---|---|---|
| `translation.recipe` | openai | `gpt-5.5-2026-04-23` |
| `translation.structure` | openai | `gpt-5.5-2026-04-23` |
| `translation.overrides` | openai | `gpt-5.5-2026-04-23` |
| `translation.framing` | openai | `gpt-5.5-2026-04-23` |
| `aesthetic_naming.name` | openai | `gpt-5.4-nano-2026-03-17` |
| `observability.fast` | anthropic | `claude-haiku-4-5-20251001` |
| `observability.reasoning` | anthropic | `claude-sonnet-5` |
| `observability.critical` | anthropic | `claude-opus-5` |

`translation.recipe` is deliberately kept at the DEEP tier. The bake-off found
the fast tier agreed with shipped classification only **5/6** (Anthropic) and
**4/6** (OpenAI), and recipe choice decides the entire Verse.

## 5. Live proofs

| Proof | Result |
|---|---|
| Translation | Full plan, correct recipe, all calls `rev=2` on OpenAI, every attempt priced. A second run hit the **validation retry branch** — 6 calls, $0.07064500 |
| Naming | Real call through the production endpoint. `openai/gpt-5.4-nano`, `rev=2`, priced $0.00032235 |
| Observer | `completed` on `claude-haiku-4-5`, non-executable preserved, ledgered as `observability.fast` |
| Image URLs | OpenAI fetched real seed images from both hosts in use. Base64 contingency **not needed** |
| Schema portability | Required-nullable Observer schema accepted by **both** providers |
| Rollback | Proven — an active revision stood down and bootstrap resumed immediately |

`routing_revision = 2` on live ledger rows is the conclusive evidence the
deployed build reads policy rather than inferring it.

## 6. Ledger, valuation and accounting

**96 attempts · $0.90958795 · 92 priced · 4 unpriced · 0 accounting gaps.**

Valuation history is append-only; `intelligence_calls` was never updated, which
the database enforces (no UPDATE grant). Only provably-unbilled attempts value
at exactly $0; everything unknown stays NULL.

## 7. Health

Anthropic `healthy` (configured, routed, reachable). OpenAI `healthy`, routed for
translation and naming. A configured-but-unrouted provider reads **idle**, not
unhealthy; a routed provider with no recent evidence reads **unknown**, not
healthy.

## 8. Admin UI

Five views — Economics, Reliability, Routing, Provider Health, Accounting — on
one screen driven by a `view` prop, matching the existing observability pattern.
Four new primitives and no chart dependency.

**Static shell delivered:** the page never scrolls. The option rail's nav and the
content container scroll independently; the rail's identity and account block
stay pinned and panel titles stick. Verified on Intelligence, Health, Accounts
and Audit at 1440px and 900px.

**29 browser checks, 0 failed**, real Chromium.

## 9. Root/admin authorization

**Built:** four mutations on the automation-policy ladder — assertCan →
requireStrongApproval (typed ack + reason) → requireExecutionIntentOrStepUp →
`opsRunLedger.startRun` **before** the effect → audit → complete/fail.

| Route | Tier | Typed ack | Execution intent |
|---|---|---|---|
| `routing/:seq/activate` | root | ACTIVATE ROUTING | yes |
| `routing/rollback` | **mod** | HALT ROUTING | **no** |
| `pricing/:seq/activate` | root | ACTIVATE PRICING | yes |
| `revalue` | root | REVALUE CALLS | yes |

Halting is cheap on purpose: an emergency stop nobody can reach is not one.

Root sees the controls; an admin sees economics and effective routing and **not**
the controls — asserted in the browser, gated by permission rather than hidden by
a route.

**Unproven:** `privileged_ops_runs` holds **0** intelligence rows. No mutation has
run through the ladder in production. That is the blocker.

## 10. Defects found and fixed

Live, costing money or losing truth:

1. **Deployed model overrides ignored.** `TRANSLATION_MODEL_*` were unhonoured, so every Self-Verse generation ran on Opus 5 instead of the operator's Haiku/Sonnet mix. My bootstrap mirrored the *code* defaults; production's answer came from the environment.
2. **Same defect, Observer tiers.** `observability.reasoning` resolved to Opus instead of Sonnet.
3. **Truncated calls valued NULL.** A billed 6,497/3,000 truncation recorded `indeterminate`; real spend left the totals.
4. **OpenAI cached input double-counted.** `cached_tokens` is a subset of `input_tokens`, so every cached token was billed twice.
5. **Zero-token dimension blocked pricing**, stranding 27 fully-reported calls at `usage_incomplete`.
6. **Unknown service tier fell back to standard rates** — priority is 2×, batch 0.5×, so it misprices in both directions.
7. **`resolveRoute` ignored a rule's `model_policy_key`**, so the column that lets an operator retier one route did nothing.
8. **Override calls ledgered as `structure`** — the exact collapse the recon flagged, surviving in the façade.
9. **Read endpoints were never reachable.** `privPortalRouteAllowlist` is an explicit enumeration and `/control-plane/intelligence/*` was absent — the Phase 6 API and the UI on it would have failed against a real backend.
10. **Activation named the wrong authority.** The CHECK required a Rora user id, but activation is privileged and the root account has no linked user — the only account allowed to activate could not satisfy the constraint recording who did.
11. **The routing view crashed the whole portal** on a malformed payload.
12. Four UI defects: 4-column table wrapping 5-column data, orphaned stat tile, camelCase labels rendered raw, and `possiblyProcessed` — "may have cost money" — rendered neutral grey because the tone map was keyed snake_case.

**My own test harness, twice leaking into production:** the naming suite called
Anthropic with a fake key and wrote failures to the production ledger. The first
fix was defeated by dotenv restoring credentials; the second by an activated
routing policy outranking the env override it relied on. The guard that holds is
the absence of a credential, applied after imports — verified 96 → 96 rows across
the whole suite.

Three harness bugs produced convincing false evidence: URL-only mocking served
JSON in place of the HTML document, then in place of the JS bundle; a fixed-byte
route slice ran into the next handler; and a set-membership check matched the
comment explaining the absence it was testing.

## 11. What remains

1. **Deploy `6dffeaebd484`** — the mutation routes, allowlist entries and UI controls are not in production.
2. **Perform one root activation through the portal.** That writes the first `privileged_ops_runs` row and closes this report's blocker.
3. **Reset the ledger** as planned. Six rows are artifacts: four from the test leak, two pre-fix `indeterminate` truncations whose billing state is frozen in an append-only table.
4. **`VALIDATE` the two activation CHECKs** once the SQL-era rows are gone.
5. Parked, unchanged: `recipeHint` validated after the destructive reroll discard (**still recommended urgent**), per-process rate-limit counting, two dead Observer knobs, `observerContract.js` stale `phase2Status`.

## 12. Test totals

**383 backend checks across 19 suites · 107 vitest across 3 files · 29 browser
checks. Zero failures.** The suites write nothing to production.

---

`INTELLIGENCE_CORE_ROLLOUT_BLOCKED`

The functional rollout is complete and live: target routing active, every
workload proven end to end, spend priced, zero accounting gaps. What is blocked
is **certification of the authorization path** — the controls exist and are
tested, but are undeployed and unexercised, and `privileged_ops_runs` is empty.
Two operator actions in §11 clear it.
