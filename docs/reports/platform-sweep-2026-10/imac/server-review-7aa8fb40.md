# Round 2.2.7 video RPC setup correction review

**REVIEW-PASS.**
PS-SAFE-WORKER-774 is corrected at source. Its eight previous failing cases now
retry at attempt 1 and hold at attempt 3. It is fixed-unverified pending release
verification, with no installed/live or owner-acceptance claim.

Exact source `7aa8fb40e61fa75cc2f15a431712762befeb0f30`, freshly fetched from
`server/platform-sweep-227-r`, against `2548eb28b8d899a0917cda597033fc24bee7aefc`.
Source message #2287; task `imac-review-server`, execution
`imac-mw8b7t21-ubhh8`, 8 November 2026. Scope is Part 6 I-03 and the current
coordinator's three points: VIDEO 774, returned-refusal precedence and the
59-video/45-image regression cases. No other issue was reviewed or raised.

## 774 — setup failures cannot publish unchecked

**C/source:** `embed-worker/safety_providers.py:436` maps RPC7 to
`unavailable_required/config` and RPC16 to `failed/auth`. The operation path at
`:827`–`:836` and per-video path at `:854`–`:868` use this mapping before ordinary
permanent/coverage handling. Both store the failure and return without an inline
resubmission. The unchanged assessment's setup exclusions now receive the right
classification, so bounded retry leads to hold instead of unchecked publication.
Noninteger operation codes are normalized before set membership; the included
malformed-code controls return typed failures instead of raising.

**I/offline:** all eight original setup-error cases pass, using the unchanged
reviewer fixture: RPC7/RPC16 in operation/per-video errors, clear layer one,
initial and exhausted attempts. All four initial cases retry; all four exhausted
cases hold. The other 51 video cases also retain their expected results.
Prior red evidence at docs commit `fc5e14759015a29b439417e6a254f345a5e752af`
shows exactly these eight failing on 2548eb28 and holding on the older accepted
base; that completed sensitivity proof carries without a rerun.

## Returned refusals retain precedence

**C/source:** the per-video setup branch at `:863`–`:865` routes an actually
returned refusal through the existing refusal-first path before returning the
setup failure. This keeps the returned refusal and avoids resubmitting it away.
Clean frames beside an RPC setup failure do not count as successful screening.

**I/offline:** the reviewer video controls still refuse beside an RPC7 error,
in extra responses, with incomplete coverage, and with layer one pending. The
expanded supplied `SetupRpcCodes` tests cover refusing and clean frames beside
both RPC7 and RPC16, initial/exhausted attempts, exact normalized status/error
shapes and one provider submission. All pass. The operation-error response has
no frames; no unreturned annotation is inferred.

## Regression, integrity and CI

**I/reviewer fixtures:** **59/59 video and 45/45 image cases pass**. The video
fixture is byte-identical to the one committed for #2285. Image inputs and
assertions are unchanged; only their evidence source pins were updated.
The 45 comprise 21 boundary cases and 24 aggregation cases; the three malformed
controls explicitly require a marked unchecked result. Layer-one state remains
unchanged in every video fixture case.

**I/supplied proofs:** worker CI subset **9/9**, unchecked_video **24/24**,
unchecked_image **25/25**, media_policy **29/29**. All HTTP, decoder, extractor
and store inputs are mocks or benign non-media byte stand-ins. No actual media,
provider, production database, device or social action. No build or install was
needed. Pillow-dependent suites were not run on this host.

**C/source boundaries:** only safety_providers.py, its video proof and six server
documentation/evidence paths changed. No API, SQL, native, client, contract or
binding change. Byte identity confirms unchanged assessment, mapping, result,
worker entrypoint, specialist implementation and island files. AST identity
confirms the existing Vision adapter/helpers, video returned-answer aggregator
and supplementary sampler are unchanged. This supports carrying #2285's 773 and
other V-1 acceptances, and #2277's prior passes. No new log or secret-bearing
payload was introduced in the reviewed delta.

**C/legal:** actual `assertLegalArtifactIntegrity` passes **357/357** bindings,
`activationAllowed=false`, with the same four pre-activation issues.

**C/hosted CI: 10/10 required jobs pass on this exact source**, with actual
`evaluateCi` returning `ok:true` and no exception. Baseline42522430204,
Secret42522430163 and Backend42522430191 completed successfully. Whole backend
Vitest **4825/4825 in 310 files**; Security **33 disposable-PG17 proof groups**;
worker9/9; frontend and legal green. The nonrequired schema job is skipped.
Own hosted-ci.json, ci-gate.json and filtered log excerpts bind these receipts.
No CI rerun was requested.

## Handoff and limits

No new finding in this corrective delta. 774 moves to fixed-unverified after
independent source verification; no release or owner acceptance is inferred.
The coordinator's separately scheduled backlog remains outside this verdict.
Unchanged island #2269, backend #2260 and native #2215 passes carry. No complete
client or physical-device verdict is added.

The coordinator can dispatch the 2.2.7 re-assembly on this source. The combined release still needs all ten required hosted jobs
green. No client implementation change is requested. Deploy, policy selection,
held counts, migrations46/47 and runtime D-066 remain in the owner's release
grant. Provider/store facts remain separate; PhotoDNA/NCMEC stay off pending
owner setup. The owner tests phones on the eventual installed release.

PS-3.01, PS-3.26 and PS-3.11 remain in progress. MAIN UI TOUCHED: none.
Skills used: none. Own reports/register/evidence only; five inherited untracked
paths preserved. No product, build, installation, production, variable or email
action. Docs commit uses `[skip ci]` on guarded `ios/platform-sweep`.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/imac/context.md @ the docs commit
named in the handoff; reviewed source is 7aa8fb40, distinct from that docs commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-7aa8fb40.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-7aa8fb40/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
