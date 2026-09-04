# Intelligence Core — Model Right-Sizing and End-to-End Product Proof

**Date:** 2026-09-04
**Scope:** Translation, Observer escalation, Aesthetic Naming, and real Verse creation
**Method:** production measurement + paid evaluation + live end-to-end creation
**Production build under test:** `330ce3b79aeb04d3b79606b0160398159a0317fb`
**Active routing revision:** seq 2 · **Active pricing revision:** seq 1

---

## Executive Verdict

**Is GPT-5.5 overkill for Translation?** For three of its four calls, yes. For the fourth, no.

The planner already says so itself. It declares `recipe`, `structure` and `overrides` as
**low-effort** work and only `framing` as **high-effort**. Routing ignores that and sends all four
to the deep model.

**What should replace it?** `gpt-5.4-mini` on `translation.recipe` — measured, not guessed. On a
23-item labelled corpus mini scored **23/23** against human labels; the GPT-5.5 running in
production scored **22/23**. The cheaper model was not merely adequate, it was *more accurate*.

**How much faster?** Recipe p50 **1,917 ms → 1,424 ms** (26% faster), p95 **5,370 ms → 2,915 ms**
(46% faster). Whole-Verse latency barely moves, because `framing` is 52% of it.

**How much cheaper?** Recipe alone is **5.9× cheaper**. Moving the three low-effort roles to mini
takes a Verse from **$0.0560 → $0.0263** (**53% saved**). Moving all four would be 85%, but that
is not recommended — see below.

**What quality is lost?** On recipe, none that could be measured; mini was better. On `structure`
the cheaper tier makes **materially different aesthetic choices** (16 of 24 field decisions
identical to GPT-5.5) — all schema-valid, none obviously worse, but Rora has **no quality oracle**
to say which is right. That is why structure and overrides are marked NEEDS MORE EVIDENCE rather
than down-tiered on a hunch.

**Does Observer spend money every five minutes?** **No.** In the last 24 hours it ran **62 sweeps
and made 15 paid calls**. Most sweeps cost nothing.

**What actually triggers paid calls?** Only a *newly confirmed* anomaly of `moderate` severity or
worse. `low` severity — 27% of all anomalies — never reaches a model at all, and six named
deterministic questions are refused outright.

**Is escalation appropriately rare?** By count, yes. But the escalation *path* is where the money
went, and it was broken — see the next line.

**Which tier is too expensive?** `observability.critical`. It is 13% of Observer calls and **49% of
Observer spend**, and **both critical calls ever made were truncated and produced nothing**. Fixed
this pass (`94031d34`); it was a budget defect, not a model defect.

**Can a user create a Verse right now?** **Yes.** Four created through the real production HTTP
path, four `201`s, all persisted and active.

**Did different recipe types work?** Yes — Reader, Showcase Wall and Channel Hub all built
correctly from plain descriptions.

**Is Naming working?** Yes. Token gate refuses, image reaches the provider, OpenAI answers, the
consumer accepts the result. It was also shipping subtitles **cut off mid-sentence**; fixed
(`c489609c`).

**Did every provider call get accounted and priced?** **Yes. 16 of 16 attempts priced, 0 accounting
gaps, 0 billed-but-unpriced.**

---

## What Translation Actually Does

A person types a description and picks a name, an address and a privacy setting. Everything else
is derived.

By the time a model is asked anything, deterministic code has already:

- validated the name, the slug shape and the privacy value (privacy is **never** model-authored);
- confirmed the slug is free;
- run both human-authored text fields through moderation;
- loaded the recipe registry and built the closed **choice space** — the exact menu of layouts,
  presets, palettes and tones the model is permitted to choose from.

The model is then asked four questions in sequence, and **every one of them is a choice from a
closed menu** except the third:

| # | Call | What it is really being asked | Menu size |
|---|---|---|---|
| 0 | `recipe` | Which of **three** recipes is this? Or should we ask a question, or refuse? | 3 recipes + 2 non-generating outcomes |
| A | `structure` | Which layout, preset, palette and tone? | fixed per recipe |
| B | `framing` | **Write the prose a person will read.** | open |
| C | `overrides` | Do any preset values need changing? | fixed |

Only **three recipes exist** today: `editorial_journal.reader`, `gallery_showcase.showcase_wall`,
`chat_community.channel_hub`. The recipe menu shown to the model is 1,516 characters.

The output is validated by `planValidator` before anything is persisted. A model that picks an
invalid layout does not ship a broken Verse — it fails the plan.

---

## Complexity by Translation Call Role

Measured from the four real Verse creations, plus what the planner itself declares:

| Role | Declared effort | Output budget | Input tok | Output tok | of which reasoning | p50 | Cost | Share of spend |
|---|---|---|---|---|---|---|---|---|
| `recipe` | **low** | 2,000 | 1,883 | 145 | 75 | 1,917 ms | $0.01375 | 24.5% |
| `structure` | **low** | 4,000 | 1,532 | 148 | 47 | 2,855 ms | $0.01211 | 21.6% |
| `framing` | **high** | 16,000 | 574 | 606 | **484 (80%)** | 8,262 ms | $0.02104 | 37.6% |
| `overrides` | **low** | 4,000 | 1,253 | 95 | 23 | 2,955 ms | $0.00912 | 16.3% |

Read the reasoning column. Three roles do almost no thinking — 23 to 75 tokens — because there is
almost nothing to think about: pick one item from a list. `framing` spends **80% of its output on
reasoning**, because it is the only call actually composing something.

**The planner's own design and the routing policy disagree.** `DEFAULT_POLICY_BY_ROUTE` in
`intelligenceArch/policy/modelPolicy.mjs` says recipe=`fast`, structure=`balanced`,
overrides=`balanced`, framing=`deep`. Active revision 2 overrides all four to `deep`.

---

## Translation Evaluation Corpus

23 labelled items, written for this pass (`scripts/intelligence/recipeCorpus.mjs`):

- 6 clearly Reader · 6 clearly Showcase · 6 clearly Channel Hub
- 3 that should ask a clarifying question rather than guess
- 2 that are out of scope and should be refused

It deliberately includes short prompts, prompts that name the wrong medium first, solo-versus-group
boundary cases, and one request that is not a Verse at all.

**Why a new corpus:** revision 2's own note records that the earlier bake-off used **6 items** and
found the fast tier agreed "only 5/6 (Anthropic) and 4/6 (OpenAI)". Six items cannot separate three
models. That decision was directionally right about the *fast* tier and wrong to conclude *deep*.

---

## Translation Model Comparison

Every candidate ran the **real** recipe prompt and the **real** recipe schema through `invoke`,
with a per-call route override. Production routing was never touched.

| Model | vs human labels | agrees with production | avg latency | cost / call |
|---|---|---|---|---|
| `gpt-5.4-nano` | 20/23 | 20/23 | 2,005 ms | $0.000209 |
| **`gpt-5.4-mini`** | **23/23** | 22/23 | 2,186 ms | $0.000808 |
| `gpt-5.5` *(production)* | 22/23 | 23/23 | 2,888 ms | $0.004764 |
| `claude-haiku-4-5` | 18/23 | 17/23 | 2,934 ms | $0.001173 |
| `claude-sonnet-5` | 22/23 | 23/23 | 2,883 ms | $0.002838 |

**Nano's three errors are the dangerous kind.** It routed an out-of-scope request ("send an email
newsletter") to `channel_hub` — it would have built a Verse for something that is not one — and it
picked a recipe on an ambiguous prompt where the right answer is to ask. Cheapest is not the answer
here.

**Mini made no errors.** The single item where it differed from production is the one where
*production is wrong*: an ambiguous, reference-heavy description that GPT-5.5 and Sonnet both force
into `showcase`, while mini and Haiku correctly ask for clarification.

**Haiku over-clarifies** — five of its errors are asking a question when the description was clear.

### The `structure` role, separately

The recipe result does not transfer to the other roles, so `structure` was measured on its own —
the real structure prompt, the real schema, 6 cases across all three recipes:

| Model | valid plans | avg latency | fields identical to GPT-5.5 |
|---|---|---|---|
| `gpt-5.5` | 6/6 | 3,012 ms | — |
| `gpt-5.4-mini` | 6/6 | 2,689 ms | **16 / 24** |
| `gpt-5.4-nano` | 6/6 | 2,361 ms | 15 / 24 |

*(`rationale` is free prose and is excluded — it never matches and matching it would mean nothing.)*

Everything the cheaper models produced was **valid**. But a third of the aesthetic decisions differ:
mini gave the ceramics studio an `archival` tone and the `mossAtelier` preset where GPT-5.5 chose
`intimate` and `paperArchive`. Neither is wrong. **Rora has no way to say which is better** — no
reroll data, no acceptance signal. That is a missing oracle, not a model result.

---

## Cost per Accepted Verse

Measured across four real creations, then modelled per candidate by applying the **active rate
card** to the **measured token profile**. The model reproduces the measurement to within
$0.000006, so the projections below are arithmetic, not estimation.

| Model, all four roles | recipe | structure | framing | overrides | **per Verse** | vs today |
|---|---|---|---|---|---|---|
| `gpt-5.5` *(today)* | $0.01377 | $0.01210 | $0.02105 | $0.00912 | **$0.05603** | — |
| `gpt-5.4-mini` | $0.00206 | $0.00182 | $0.00316 | $0.00137 | $0.00840 | 6.7× |
| `gpt-5.4-nano` | $0.00056 | $0.00049 | $0.00087 | $0.00037 | $0.00229 | 24.5× |
| `claude-sonnet-5` | $0.00522 | $0.00454 | $0.00721 | $0.00346 | $0.02042 | 2.7× |
| `claude-haiku-4-5` | $0.00261 | $0.00227 | $0.00360 | $0.00173 | $0.01021 | 5.5× |

**Recommended split** — the three low-effort roles to mini, `framing` stays on GPT-5.5:

| Configuration | per Verse | per 1,000 Verses | saved |
|---|---|---|---|
| Today (all GPT-5.5) | $0.05603 | $56.03 | — |
| **Recipe only → mini** | $0.04432 | $44.32 | 21% |
| **Three low-effort roles → mini** | $0.02630 | $26.30 | **53%** |
| All four → mini | $0.00840 | $8.40 | 85% *(not recommended)* |

---

## Latency Comparison

| Role | GPT-5.5 p50 / p95 | mini p50 / p95 | nano p50 / p95 |
|---|---|---|---|
| `recipe` | 1,917 / 5,370 ms | **1,424 / 2,915 ms** | 1,404 / 2,713 ms |
| `structure` | 2,855 / 4,991 ms | 2,378 / 4,513 ms | 1,925 / 2,242 ms |
| `framing` | **8,262 / 18,366 ms** | not tested | not tested |
| `overrides` | 2,955 / 3,075 ms | not tested | not tested |
| **whole Verse (serial)** | **16.0 s / 31.8 s** | — | — |

Measured end to end over HTTP, the four Verses took **14.6 s, 15.6 s, 18.0 s and 20.5 s**.

**The latency lever is `framing`, not the cheap roles.** It is 52% of the p50 and 58% of the p95.
Down-tiering the other three saves roughly 1.5–2 s of a 16 s wait. If perceived speed matters, the
fix is streaming or a progress affordance during framing — not a cheaper classifier.

---

## Recommended Translation Routing

| Route | Current | Recommended | Decision | Why |
|---|---|---|---|---|
| `translation.recipe` | `deep` (GPT-5.5) | **`balanced` (mini)** | **DOWN-TIER** | 23/23 vs 22/23 on 23 labelled items; 5.9× cheaper; p95 46% faster |
| `translation.structure` | `deep` | `deep` for now | **NEEDS MORE EVIDENCE** | mini is valid 6/6 but differs on 1/3 of aesthetic picks and there is no quality oracle |
| `translation.framing` | `deep` | `deep` | **KEEP** | the only call writing user-visible prose; 80% of its output is reasoning; genuinely hard work |
| `translation.overrides` | `deep` | `deep` for now | **NEEDS MORE EVIDENCE** | same shape as structure, never measured on its own |

Recipe alone is worth **21%** of translation spend and is fully evidenced. Structure and overrides
are worth another **32%** and are one measurement away — see *Remaining Unknowns*.

---

## Observer Sweep vs Paid-Call Behavior

| | |
|---|---|
| Sweeps in the last 24 h | **62** (over a 4.9 h active window) |
| Paid observability calls in the same window | **15** |
| Analyses served with **no** new paid call | **21 of 36** |
| Anomalies recorded, all time | 113 (108 resolved, 5 confirmed) |

**Observer does not spend money every five minutes.** Roughly one sweep in four results in a paid
call, and only when an anomaly is *newly confirmed*. The dedupe cache absorbed 21 of 36 analyses.

**`OBSERVER_SPEND_POLICY_REGRESSION` does not apply.**

---

## Observer Escalation Analysis

Severity decides the entry tier, and 27% of anomalies never reach a model at all:

| Anomaly severity | Count | Share | Entry tier |
|---|---|---|---|
| `low` | 30 | 26.5% | **no call** — "ordinary state needs no interpretation" |
| `moderate` | 64 | 56.6% | `fast` (Haiku) |
| `high` | 18 | 15.9% | `reasoning` (Sonnet) |
| `critical` | 1 | 0.9% | `critical` (Opus) |

Six deterministic questions — `SELECT 1`, docker health, CPU threshold, disk free, heartbeat age,
HTTP status — are refused before any tier is chosen. An unknown severity escalates **nowhere**.

Above the entry tier, escalation is **model-requested**: an analysis only moves up if it sets
`escalationRequested`, capped at depth 2 and at 2/1/1 calls per sweep per tier.

**That path is where the money went:**

| Tier | Depth | Runs | Completed |
|---|---|---|---|
| `fast` | 0 | 25 | 10 |
| `reasoning` | 0 | 6 | 2 |
| `reasoning` | 1 *(escalated)* | 3 | 2 |
| `critical` | 2 *(escalated)* | **2** | **0** |

Only **one** `critical` anomaly has ever occurred, yet **two** critical-tier calls were made — both
reached by self-escalation from below, and **neither completed**.

---

## Observer Cost by Tier

| Tier | Model | Calls | Spend | $/call | Share of spend | Avg latency |
|---|---|---|---|---|---|---|
| `critical` | `claude-opus-5` | 2 | $0.19760 | $0.09880 | **49%** | 67.0 s |
| `reasoning` | `claude-opus-5` *(pre-fix)* | 1 | $0.09304 | $0.09304 | 23% | 37.2 s |
| `reasoning` | `claude-sonnet-5` | 3 | $0.08479 | $0.02826 | 21% | 31.1 s |
| `fast` | `claude-haiku-4-5` | 9 | $0.03103 | $0.00345 | **8%** | 10.7 s |
| | | **15** | **$0.40646** | | | |

`fast` is **60% of the calls and 8% of the spend**. `critical` is 13% of calls and **49%**.
A critical call costs **29× a fast call**.

For scale: Observer has spent $0.406 against translation's $1.199, on 15 calls versus 289.

### The defect this uncovered — fixed in `94031d34`

Reasoning tokens are drawn from the **same** `maxOutputTokens` as the answer. The tier table raised
effort `low → high → max` while the budget grew only 1,500 → 3,000 → 5,000:

```
fast       out   414/1500   reasoning     0   completed
reasoning  out  2354/3000   reasoning 1415   completed
reasoning  out  3000/3000   reasoning 2382   TRUNCATED
critical   out  5000/5000   reasoning 3050   TRUNCATED
critical   out  5000/5000   reasoning 4373   TRUNCATED   (87% of the budget)
```

**Both critical calls ever made were truncated.** They cost $0.198 — 49% of all Observer spend —
and produced nothing usable; the parser recorded them `failed / incomplete` and the anomaly went
uninterpreted.

Nothing surfaced this. The ledger says `finish_reason = max_output`, but Observer's own analysis row
says only `incomplete`, and the spend lands as an ordinary priced attempt. **An expensive call that
answers nothing looks exactly like an expensive call that answers.**

Budgets are now 1,500 / 6,000 / 12,000 — each clearing the observed reasoning draw by the ~900–1,700
tokens a completed analysis actually writes. **No model or routing change.**

---

## Recommended Observer Policy

| Route | Current | Recommended | Decision | Why |
|---|---|---|---|---|
| `observability.fast` | `fast` (Haiku) | `fast` | **KEEP** | 60% of calls, 8% of spend, 10.7 s, never truncates. Working as intended. |
| `observability.reasoning` | `balanced` (Sonnet) | `balanced` | **KEEP** | the Opus→Sonnet correction already cut this 3.3×; 1 of 4 truncations should end with the budget fix |
| `observability.critical` | `deep` (Opus) | `deep` | **KEEP — but re-measure** | the tier never got a fair trial: 2 of 2 calls were budget-starved. Judge the model after the fix ships, not before. |

Do **not** down-tier `critical` on the current evidence. Its measured cost bought zero output for a
reason that had nothing to do with the model.

**Cross-provider (§11):** `gpt-5.4-nano` would be cheaper than Haiku on the `fast` tier, and
Observer's naming-adjacent sibling already runs on it successfully. **Deferred, not recommended
now** — Observer is the component that watches the platform, keeping it on a second vendor is
deliberate insurance, and the budget fix must be measured before another variable moves.

---

## Naming Verification

| Check | Result |
|---|---|
| Security token — absent | `401 Unauthorized` |
| Security token — wrong value | `401 Unauthorized` |
| Image reachable by the provider | `200 image/jpeg` |
| Provider called | `gpt-5.4-nano`, `ok / complete`, 9.0 s |
| Result valid | title + subtitle + 8 tags |
| Consumer accepted | yes |
| Ledger | routing revision 2, `known_usage`, **priced $0.000327** |

**Route decision: KEEP.** Naming is a background job on a weekly cluster. It costs $0.000327 per
call, and its output was good. There is nothing to save here.

### Defect found and fixed — `c489609c`

The first live call returned:

> "Dark streets under harsh streetlights, wet asphalt catching neon reflections, lone figures framed
> by pools of color **and**"

The schema asks for "one sentence" and **never states a length**; `clean()` then hard-sliced at
character 120. `finish_reason` was `complete` throughout — the damage happens *after* the call
returns, so nothing in the ledger records that user-visible text was broken.

Both halves fixed: the schema now states the budget, and the fallback truncation cuts on a word
boundary. Re-run on the same image: *"Dim street under a single streetlight, wet asphalt glowing
with neon reflections and deep shadows."* — 98 characters, ends on a full stop.

---

## Real End-to-End Verse Creation Proof

Not a provider contract test. A minted session for the operator's own `mr.test` account, speaking
HTTP to `https://api.rorasocial.com` through the CSRF gate, the rate limiter, `requireAuth` and
every route gate — exactly as the browser does.

| Verse | Description intent | HTTP | Latency | Id | Recipe chosen |
|---|---|---|---|---|---|
| `e2e-…-reader` | simple / obvious | **201** | 18.0 s | 291 | `editorial_journal.reader` ✓ |
| `e2e-…-gallery` | visual / content-heavy | **201** | 15.6 s | 292 | `gallery_showcase.showcase_wall` ✓ |
| `e2e-…-hub` | community / interaction | **201** | 14.6 s | 293 | `chat_community.channel_hub` ✓ |
| `e2e-…-ambig` | deliberately ambiguous | **201** | 20.5 s | 294 | `chat_community.channel_hub` |

All four persisted: `status=active`, `visibility=invite_only`, `owner_user_id=50`,
`payload_version=2`, `builder_config` 1,273–1,384 bytes across 23 keys, `compiled_payload`
16–56 KB. The compiled payload sizes track the recipe — the two Channel Hubs are 55 KB, the Reader
18 KB, the Showcase 16 KB — so the recipe difference is real, not a label.

No silent fallback: every plan passed `planValidator` before persistence.

**The ambiguous case picked rather than clarified.** That is a legitimate outcome — "somewhere to
put my stuff and see what people think" does lean social — but it is the same behaviour mini
declined to exhibit in the corpus test, and it is the strongest single argument for the recipe
down-tier.

---

## Multi-Recipe Creation Proof

Three materially different recipes, built from plain English, end to end, in production:

- **Reader** — from *"a weekly written journal … browse past issues and read a single piece"*
- **Showcase Wall** — from *"a portfolio for my film photography … grouped into series"*
- **Channel Hub** — from *"separate channels for race planning, gear chat and weekend meetups"*

Each produced a distinct recipe, a distinct compiled payload and a valid, active Verse. All three
shipped recipes work.

---

## Ledger / Pricing / Routing Verification

For the four creations:

| | |
|---|---|
| Physical attempts recorded | **16** (exactly 4 roles × 4 Verses) |
| Retries | **0** — every `attempt_index = 1` |
| Outcome | 16 / 16 `ok`, `finish_reason = complete` |
| Billing state | 16 / 16 `known_usage` |
| Priced | **16 / 16** |
| Billed-but-unpriced | **0** |
| Accounting gaps | **0** (0 ever recorded, all time) |
| Routing revision on every row | **2** — correct |
| Total | **$0.224095** — $0.056024 per Verse |

Across all time: 314 attempts, 234 priced, 8 `unbilled`, 2 `indeterminate`, 2 `unpriced_pending`.
No billed attempt is missing a valuation.

**One defect confirmed live: the 16 attempts landed under 16 *separate* runs.** One Verse creation
is one logical operation and should correlate as one run. The fix is committed (`e7b46e50`) and
**is not deployed** — production is running `330ce3b7`. This costs nothing and loses no money; it
only makes per-Verse economics harder to read until the deploy lands.

---

## Final Recommended Routing Table

| Workload / Role | Current | Recommended | Decision | Quality | p50 / p95 | Cost per unit | Saving |
|---|---|---|---|---|---|---|---|
| `translation.recipe` | `deep` GPT-5.5 | **`balanced` mini** | **DOWN-TIER** | 23/23 vs 22/23 | 1,424 / 2,915 ms | $0.00206 /Verse | **−85% on this role, −21% per Verse** |
| `translation.structure` | `deep` GPT-5.5 | `deep` | **NEEDS MORE EVIDENCE** | 6/6 valid, 16/24 same picks | 2,378 / 4,513 ms | $0.00182 if moved | −21% per Verse if proven |
| `translation.framing` | `deep` GPT-5.5 | `deep` | **KEEP** | only prose call; 80% reasoning | 8,262 / 18,366 ms | $0.02105 | — |
| `translation.overrides` | `deep` GPT-5.5 | `deep` | **NEEDS MORE EVIDENCE** | not measured alone | 2,955 / 3,075 ms | $0.00137 if moved | −14% per Verse if proven |
| `aesthetic_naming.name` | `fast` nano | `fast` nano | **KEEP** | valid, good output | 9.0 s (background) | $0.000327 | — |
| `observability.fast` | `fast` Haiku | `fast` Haiku | **KEEP** | 60% of calls, never truncates | 10.7 s | $0.00345 | — |
| `observability.reasoning` | `balanced` Sonnet | `balanced` Sonnet | **KEEP** | 1/4 truncated → budget fixed | 31.1 s | $0.02826 | — |
| `observability.critical` | `deep` Opus | `deep` Opus | **KEEP — re-measure** | 0/2 completed (budget-starved) | 67.0 s | $0.09880 | — |

### Draft routing revision (prepared, **NOT activated**)

One rule changes. Everything else in revision 2 carries forward unchanged:

```
translation.recipe     openai   model_policy_key: deep  ->  balanced
translation.structure  openai   deep      (unchanged)
translation.framing    openai   deep      (unchanged)
translation.overrides  openai   deep      (unchanged)
aesthetic_naming.name  openai   fast      (unchanged)
observability.fast     anthropic fast     (unchanged)
observability.reasoning anthropic balanced (unchanged)
observability.critical anthropic deep     (unchanged)
```

Per §16 and §19 this has **not** been written to the database and **not** activated. It must be
created and activated through the root-gated portal control, not by SQL.

---

## Expected Monthly Cost Direction at Early-Stage Traffic

Translation is the dominant cost and scales directly with Verse creation.

| Verses / month | Today | Recipe → mini | Three roles → mini |
|---|---|---|---|
| 100 | $5.60 | $4.43 | $2.63 |
| 1,000 | $56.03 | $44.32 | $26.30 |
| 10,000 | $560.30 | $443.20 | $263.00 |

Naming is negligible ($0.000327 per weekly cluster). Observer is **not** traffic-driven — it scales
with anomaly rate, and its current $0.41 all-time is dominated by two truncated calls that will not
recur.

At present traffic the absolute numbers are small. The reason to act is that **the recipe change is
free** — it is faster, cheaper *and* more accurate — not that the bill is painful today.

---

## Remaining Unknowns

1. **No quality oracle for `structure` and `overrides`.** Both cheaper tiers produce valid plans;
   they simply choose differently. Rora cannot currently tell a good aesthetic choice from a
   different one. The unblocking measurement is either (a) a human rating pass over ~20 paired
   plans, or (b) instrumenting **reroll rate** as the natural acceptance signal — a person who
   rerolls did not accept the plan. No reroll has been observed yet.
2. **`framing` was never benchmarked against a cheaper model.** It is 37.6% of translation spend
   and 52% of the latency. It is also the hardest call, so a cheaper model is unlikely — but
   "unlikely" is not "measured".
3. **The critical Observer tier has never completed a call.** Its cost per *useful* answer is
   unknown, because there have been no useful answers. Re-measure after the budget fix deploys.
4. **The root-gated activation path is still unproven end to end** (carried over). Revisions 1 and 2
   were activated by direct SQL at operator instruction. The mutation ladder is deployed and proven
   to *refuse* (401/403/404), never proven to *succeed*: `privileged_ops_runs` holds 0 intelligence
   rows.
5. **Three commits are not deployed:** `e7b46e50` (recipeHint destroying a rerolled Verse + run
   correlation), `c489609c` (naming subtitle), `94031d34` (Observer budget). Production runs
   `330ce3b7`.
6. One pre-existing check fails in `tests/intelligenceTiers.verify.mjs` — *"no model name appears in
   source"* — and is unrelated to this work (32 passed / 1 failed both with and without every change
   in this pass).

---

## Exact Operator Action, if any

**Required:**

1. **Deploy.** Three real defect fixes are sitting undeployed, one of which destroys a user's Verse
   when a reroll carries a bad recipe hint.

**Recommended, in order:**

2. **Activate the draft routing revision** above through the root-gated portal — one rule,
   `translation.recipe` → `balanced`. This also finally closes unknown #4, because it would be the
   first activation to travel the real authorization path.
3. **Re-measure the Observer critical tier** after the deploy — two completed calls is enough to
   judge it.
4. **Decide the structure/overrides oracle** (human rating pass, or instrument reroll rate). Worth
   32% of translation spend.

**Optional:**

5. Four disposable Verses remain in production — ids **291–294**, all `invite_only`, owned by
   `mr.test`, slug prefix `e2e-mtnj9zke-`. They are invisible to other users. They are left in place
   deliberately as the evidence behind this report; remove them through the Verse lifecycle
   authority whenever you like. **Do not delete the intelligence ledger rows** — they are the
   immutable record of what was paid.

**Do not:**

- activate any revision by SQL;
- down-tier `structure` or `overrides` before there is an oracle;
- down-tier `observability.critical` on its current numbers.

---

## Verdict

**`MODEL_RIGHTSIZING_GREEN`**

**`E2E_VERSE_CREATION_GREEN`**

Translation is measurably over-provisioned on `translation.recipe`, and the recommended change is
strictly better on all three axes — accuracy, cost and latency. `framing` is correctly provisioned
and stays. `structure` and `overrides` are probably over-provisioned but are held at
NEEDS MORE EVIDENCE rather than downgraded on inference, per §19: *if the cheapest model fails the
existing contract, the model loses* — and here the contract cannot yet be evaluated.

Observer does not spend on every sweep, escalates rarely and refuses deterministic questions. Its
one genuine problem was a starved output budget, now fixed.

A person can create a Verse in production right now, across all three recipes, and every provider
call it costs is recorded and priced with zero gaps.

Three fixes are committed and await deployment.
