# Round 2.2.7 worker aggregation correction review

**REVIEW-PASS.**
PS-SAFE-WORKER-770 and PS-SAFE-WORKER-772 are corrected and independently
accepted at source. Both move to fixed-unverified pending release verification.
PS-FUNC-WORKER-771 remains accepted. No new finding in this delta.

Reviewed exact source `a40fa6192e36c2e03e80941b73edf30e86c68802`, freshly fetched
from `server/platform-sweep-227-r`, against
`8358469a9bbcf08f45221cf8a60366a81a1c4657`. Task `imac-review-server`, execution
`imac-mw897xyi-859jh`, source message #2275, 8 November 2026. Scope is Part 6
I-03 and the current coordinator's delta instruction: residual 770 and 772.
The source changes only safety_providers.py, media_assessment.py, their proof,
and seven server documentation/evidence files. No product edits by this reviewer.

## 770 — every returned refusal is retained

**C/source:** `embed-worker/safety_providers.py:317`–`:318` collects annotation
objects before validating response cardinality or handling per-entry errors.
The separate `answers` collection still contains only attributable responses
without errors and with the expected count. `_returned_verdict` at `:447`
evaluates all observed annotations for refusal before considering clean answers.
`media_assessment.py:223`–`:231` applies that refusal before any unchecked rule.

This preserves a certain adult/violence refusal when its own entry also reports
an error, when another frame fails, when a later batch fails, or when a response
contains too few or too many entries. A clean annotation in a failed entry or
miscounted response is not counted as a clean completed frame. It cannot bypass
the failure's retry or setup rule. No result is inferred for a request that was
never sent or a frame for which no annotation was returned.

**I/offline:** all eight residual 770 cases from #2273 now refuse as expected:
adult/violence, same-entry RPC3/RPC13, and short/extra response counts. The original
twelve mixed-frame/batch refusal cases still refuse. The server's expanded proof
also covers malformed errors beside refusing annotations, both attempts 1 and 3,
and clean annotations beside errors. All pass on the exact exported source.

The earlier provider-contract rationale carries: Google's documented annotation
shape permits a populated annotation alongside an error, as linked in the
[previous review](server-review-8358469a.md). No new provider assumption is needed.

## 772 — failure order no longer changes publication

**C/source:** the adapter now retains every failure. At
`embed-worker/safety_providers.py:329` and `_failure_rank` at `:432`, the deciding
failure is selected by setup, then transient, then other errors; the first
within a rank is retained. The full normalized failure list is returned, with
independent Vision and own-failure markers. `media_assessment.py:232`–`:245`
checks all failures for own/setup exclusions and outstanding transient retries.
An actual returned refusal has already taken precedence at that point.

**I/offline:** the six erroneous outcomes from #2273 now follow policy. RPC3 then
HTTP401/403 retries at attempt 1 and holds at attempt 3. RPC3 then HTTP503/RPC13
retries at attempt 1; at attempt 3 those transient cases still publish unchecked.
The isolated-error controls retain their expected behavior. The supplied proof
also covers reversed batch order, transport and malformed-body failures, two
per-image errors in either order within one response, and Rora's own request
guard after a Vision failure. A returned refusal still dominates an own guard;
an own guard without a refusal never becomes an unchecked pass.

## Verification and carried boundaries

**I/local reviewer fixtures: 45/45 expected outcomes.** The original 21-case
reviewer fixture and subsequent 24-case aggregation fixture were rerun unchanged
in their inputs and expected outcomes; only the source pin and the second
fixture's closure assertions changed. All 14 wrong outcomes recorded at
8358469a now have the expected result. Their original red evidence remains in
`evidence/server-review-8358469a/` at review commit 6b950bf6; it was not rerun.

**I/local supplied proofs:** `python3 -I .../proofs/run_worker_proofs.py --ci`
passes **8/8**, including media_policy **29/29** and unchecked_image **25/25**.
The latter exercises the real adapter, mapping, assessment, result builder and
worker entry paths with mocked decoder/HTTP. The peer red receipt separates
21 new behavioral failures from 37 assertions affected only by result-shape
additions; it is not described as 58 distinct behavioral regressions.

All media/provider inputs were mocks or benign non-image stand-ins. No real
imagery, provider call, live database, phone or production action was used.
Pillow-dependent suites were not run on this host; Pillow remains unavailable.
No build or install was needed, and no gate was bypassed.

**C/source:** 771's `_image_error` helper is unchanged by AST identity and its
three original malformed-error controls still pass. Earlier mappings stay outside
the .2 unchecked rule. Known-content and child-safety capability boundaries are
unchanged and fail closed. Normalized failures and partial/unchecked markers
contain status/codes/counts, with no raw annotation or credential added to logs.
No secret was found in the reviewed delta.

The call-island files, media_policy.py, media_result.py, worker entrypoint and
legal release manifest are byte-identical to the previous head. Thus the island
126 acceptance from #2269, native #2215 and backend #2260 passes carry. No new
complete-client or physical-device verdict is claimed. No migration, API,
authorization or native change requires fresh coverage here.

**C/legal:** the actual `assertLegalArtifactIntegrity` passes **357/357** bindings
on the exact scoped export. `activationAllowed=false`; the same four existing
pre-activation issues remain. No binding refresh was needed.

## Hosted CI

**10/10 required hosted jobs pass on this exact commit; actual `evaluateCi`
returns `ok:true`, without an exception.** Baseline run42517585252,
Secret42517585261 and Backend42517585260 completed successfully. Whole backend
Vitest passes **4825/4825 in 310 files**. Security logs include **33 disposable
PostgreSQL17 proof groups**. Worker proofs, legal integrity and frontend are green.
The optional Public Schema Exposure job is skipped and is not a required gate.
Own `hosted-ci.json`, `ci-gate.json` and `hosted-log-excerpts.json` record the
exact-head runs, jobs and selected verification output.

## Handoff and remaining limits

No blocking finding remains in this corrective delta. The coordinator may route
2.2.7 re-assembly after this source review. The combined release must retain all
ten required CI jobs green; review acceptance grants no production action.

The server's unchanged SupplementaryVideoFrames observation remains a separate
coordinator triage item outside this correction. No finding disposition or fix
is inferred for it. The production policy pin and held counts remain UNKNOWN
until authorized reads; migration46/47 application/runtime verification,
provider/store setup and owner phone observations remain release work. Existing
setup-failure and video policy behavior was preserved, not broadened by this review.

MAIN UI TOUCHED: none in this delta; prior approved island126 carries.
Skills used: none. No deploy, policy write, environment change, user email,
build/install or social action. Five inherited untracked paths preserved. No owner
acceptance claimed. Own report/register/context/evidence only.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-a40fa619.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-a40fa619/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/findings.json
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
