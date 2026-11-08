# Round 2.2.7 worker correction review

**CHANGES-REQUIRED.** PS-FUNC-WORKER-771 is fixed at source (fixed-unverified
pending release). PS-SAFE-WORKER-770 is partially corrected but remains open.
New P2 PS-SAFE-WORKER-772 records failure-order dependent publication.

Reviewed exact source `8358469a9bbcf08f45221cf8a60366a81a1c4657`, freshly fetched
from `server/platform-sweep-227-r`, as a delta from
`4aeb6b01abd412244bbc6005b896d36ccc77afd2`. Task `imac-review-server`, execution
`imac-mw88mykx-phmwl`, source message #2271, 8 November 2026. This is the
coordinator-authorized correction for #2269 under Part 6 I-03 and owner #2265.
The four changed worker files and six server evidence/report files are enumerated
in `evidence/server-review-8358469a/source-boundaries.json`.

## P1 — 770 remains open: returned refusals still disappear

**C/source:** `embed-worker/safety_providers.py:313`–`:317` continues past any
entry containing a truthy `error`, before saving its `safeSearchAnnotation`.
An entry may contain both. Google's
[AnnotateImageResponse contract](https://docs.cloud.google.com/vision/docs/reference/rest/v1/AnnotateImageResponse)
says populated annotations remain valid when an error is also present.
This is a documented response shape, not a demand to infer an unreturned result.

**I/offline:** a single still-image response containing a returned adult or
violence `VERY_LIKELY` annotation plus RPC3 or RPC13 is published unchecked in
all four tested combinations. The real parser drops the annotation; no
`returned` verdict reaches `media_assessment.apply_unchecked_rule`. RPC3 is
eligible immediately; the RPC13 probe uses exhausted attempts. No imagery or
provider request was used.

The touched parser also checks response cardinality at `:309`–`:311` before
reading any annotations. For two requested frames, a short response with one
refusing entry, or an oversized response with a refusal in an expected position,
is treated as entirely unanswered. Four further adult/violence fixtures publish
at attempt 3 despite the returned refusal. These are deliberately malformed
response controls, not a claim that Google normally returns the wrong count.
Do not grant a clean result from an ambiguous response: retain the observed
refusal while keeping incomplete coverage/failure information.

Required correction: retain and evaluate valid returned annotations independently
of an entry's error and of a batch's malformed cardinality, before deciding
whether the remaining unanswered portion qualifies for publication. Preserve the
original errors and bounded retry behavior. A returned refusal must dominate.
Extend the same correction and proof coherently; do not assign a new ID to this
remaining part of 770.

## P2 — 772: an earlier image error masks a stronger later failure

**C/source:** `embed-worker/safety_providers.py:300`, `:306`, `:310` and `:315`
retain only `first`. The new continuation after per-image errors can therefore
observe a later auth/config or transient failure and throw away its policy
meaning. `media_assessment.py:170`–`:172`, `:220`–`:227` still distinguish setup
failures and transient retries from permanent unchecked publication, but receive
only the first error.

**I/offline:** a two-batch image receives RPC3 in batch 1, then HTTP401/403 in
batch 2. It releases at attempts 1 and 3 (four cases). Each setup failure alone
correctly retries at attempt 1 and holds at attempt 3. With RPC3 first and
HTTP503 or RPC13 second, attempt 1 releases instead of retrying (two cases).
The same transient failures alone retry. At attempt 3, the mixed transient cases
correctly qualify for unchecked release (two passing terminal controls).

Required correction: derive the policy failure from all observed failures rather
than their order, preserving setup/own-read exclusions and transient retry
requirements, with returned refusals taking precedence. The first error can
remain diagnostic information without being the only input to the outcome.
Add mixed-error and batch-order controls. This is a worker policy/availability
boundary, not a demonstrated bypass of API authorization or child-safety matching.
No owner decision is needed for either correction.

## Accepted corrections and carried evidence

**I/local:** the original `reviewer_vision_boundaries` probe, with only its source
pin and closure assertions updated, now passes **21/21**: twelve mixed-frame
refusals, six unchanged controls, three malformed-error shapes normalized into
marked unchecked results. The source's `_image_error` accepts only integer,
non-boolean RPC codes; it no longer chains `.get` or hashes invalid types.
771 moves to fixed-unverified; its original evidence remains in the register.

The additional current-delta probe has **24 cases: 14 reproduced wrong outcomes
and 10 controls with expected outcomes**. Eight wrong outcomes are residual770;
six are772. These files exercise the real adapter, policy and assessment, with
only decoder and HTTP stubs. All bytes are benign stand-ins. The script's passing
exit means the documented defects reproduced; it is not a product test pass.

`python3 -I .../proofs/run_worker_proofs.py --ci` passes **8/8**, including
media_policy **29/29** and unchecked_image **21/21**. The supplied tests cover
mixed answers in separate entries/batches and malformed error types, but miss
the two remaining aggregation boundaries above. No Pillow-dependent suite was
run; Pillow is unavailable on this host. No tests used real media, a provider,
a live database, or a phone.

**C/source:** known-content and child-safety capabilities remain outside the
unchecked-image rule. The new partial marker carries failure kind/code and
frame counts; the logger uses counts/mapping/attempt. No secret was found in the
reviewed delta. No migration, API, authorization, native or client byte changed.
The one-line call-island files are byte-identical to #2269, so its accepted
source/peer-browser evidence carries without a build or rerun. Earlier #2260
backend and #2215 native passes carry. No new complete-client review is claimed.

**C/legal:** release.json is byte-identical; all **357/357** source bindings
pass the real `assertLegalArtifactIntegrity` on the exact scoped export.
`activationAllowed=false`; the same four pre-activation issues remain.

## Hosted CI

**10/10 required jobs green on this exact head; actual `evaluateCi` returns
`ok:true`, with no exception.** Baseline run42516210433, Secret42516210335,
and Backend42516210571 all completed successfully. The whole backend suite
passes4825/4825 in310 files. Security logs include33 disposable-PG17 proof
groups and the CI-gate tests; worker8/8, legal integrity and frontend all green.
The optional Public Schema Exposure job is skipped and is not a required job.
Receipts: `hosted-ci.json`, `ci-gate.json`, `hosted-log-excerpts.json`.
These jobs do not exercise the reproduced remaining boundaries.

## Remaining work and limits

Server should address residual770 and772 together, preserving accepted771,
and publish one corrected exact head with all ten required hosted jobs green.
The coordinator can then dispatch re-assembly after a passing independent review.
No CI exception applies to this combined source or the release.

The server's #2271 note flags the pre-existing SupplementaryVideoFrames behavior
as a separate coordinator triage question. It is unchanged and outside this
correction; no new verdict or implementation was made here. Production mapping
pin/held counts, migration46/47 application/runtime receipts, provider setup and
owner phone observations remain separate release work. No production action,
policy update, environment change, deploy, build, install, email or social action
occurred. Five inherited untracked paths remain intact. This review edits only
own reports/register/evidence. No owner acceptance is claimed.

MAIN UI TOUCHED: none in this delta; prior approved call-island126 carries.
Skills used: none.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-8358469a.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-8358469a/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/findings.json
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
