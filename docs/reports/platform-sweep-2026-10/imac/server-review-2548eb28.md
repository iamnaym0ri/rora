# Round 2.2.7 V-1 video and sampler review

**CHANGES-REQUIRED: PS-SAFE-WORKER-774 (P2).** The new unchecked-video path
publishes videos when the completed provider operation reports a permission or
authentication failure. This violates V-1's setup-failure exclusion. The same
inputs held on the previous accepted source. The sampler correction 773 is
independently accepted at source; 770–772 and unchanged prior passes carry.

Reviewed `2548eb28b8d899a0917cda597033fc24bee7aefc`, freshly fetched from
`server/platform-sweep-227-r`, source message #2283. Base is PASS #2277's
`a40fa6192e36c2e03e80941b73edf30e86c68802`; intermediate release
`0265966aef150880ea7e57bd4cee3bd84b812f06` changes only server documentation.
Execution `imac-mw8am58i-aeijm`, task `imac-review-server`, 8 November 2026.
Scope: Part 6 I-03 and the coordinator's six V-1 points only. The product delta
changes media_policy.py, media_assessment.py and safety_providers.py, plus six
proof files. No API, SQL, client, native, specialist implementation or binding
change. No product code was edited by this reviewer.

## Required correction — 774

**C/source:** new `embed-worker/safety_providers.py:690`–`:695` marks failed
Video Intelligence results `videoUnanswered`. The operation error path at
`:814`–`:821` classifies RPC7 and RPC16 as `permanent`; the per-video path at
`:833`–`:838` classifies both as `coverage`. New
`embed-worker/media_assessment.py:268`–`:283` excludes only normalized auth/config
failures and therefore converts these results into completed/pass, with an
unchecked marker, under `.2`.

These are documented provider responses, not malformed status values. Google's
[Video Intelligence status definition](https://docs.cloud.google.com/video-intelligence/docs/reference/rest/Shared.Types/Status)
uses numeric RPC codes. The official [RPC enum](https://github.com/googleapis/googleapis/blob/master/google/rpc/code.proto)
defines 7 as permission denied and 16 as unauthenticated, equivalent to HTTP403
and HTTP401. A completed operation's error, or an individual
[video annotation's error](https://docs.cloud.google.com/video-intelligence/docs/reference/rest/v1/AnnotateVideoResponse),
can carry this status inside an HTTP200 response. Testing only the HTTP envelope
does not cover that case.

**I/offline regression:** the independent reviewer fixture exercises RPC7 and
RPC16 at both operation and per-video levels, with layer one completed clear,
at attempts 1 and 3. All **8/8 incorrectly release** on 2548eb28. Each becomes
completed/pass, gains the unchecked marker and produces a valid media_result
with `decision.action=release`; no schema validation error stops the decision.
This is worker/result evidence, not an applied database or live publication claim.
The identical eight setup inputs on the accepted a40fa619 worker **all hold**.
The inherited classification existed earlier, but the release outcome is new
in this delta. It is therefore a blocking delta regression, not a pre-existing
out-of-scope finding.

**Requested correction:** normalize RPC authentication/permission statuses in
both error locations before unchecked conversion, preserving V-1's precedence:
an actually returned refusal still wins; otherwise setup failures cannot publish.
Add operation/per-video RPC7/RPC16 cases at initial and exhausted attempts, with
clear layer one and refusing-frame controls. Preserve the existing allowed
unchecked cases, bounded transient retries and specialist gates. No contract,
policy expansion or client change is requested.

## Six-point result

| V-1 point | Result and focused evidence |
|---|---|
| 1. Returned certain refusal wins | Accepted C/I. `_video_returned_verdict` at safety_providers.py:432 and collection at :826 inspect all returned frame annotations before count/error/coverage handling. Assessment :251 applies refusal first. Independent controls refuse beside RPC7, in extra responses in both orders, and with incomplete coverage, including while layer one is pending. These do not resubmit away the refusal. Video Intelligence returns the adult dimension; the sampler also tests violence. |
| 2. Setup or own-read failures hold | **774 blocks the RPC status cases above.** HTTP401/403 on both submission and polling retry then hold. No credentials, no operation store, inline limit, missing bytes, digest mismatch and resolver failure never become unchecked releases. |
| 3. Transient retries come first | Accepted C/I for the delta: HTTP503 and transport failures retry at attempt 1 and publish unchecked only at attempt 3. Assessment :272 preserves this precedence. |
| 4. Remaining uncheckable video publishes | Accepted C/I apart from 774's setup misclassification. Empty frames and other allowed failures carry an unchecked marker under `.2`; `.1` and launch controls continue to hold. Supplied video proofs also cover missing/UNKNOWN likelihood, timeout, ordinary errors and both worker entry paths. |
| 5. Layer one must be clear, unchanged | Accepted C/I. `_layer_one_passed` at media_assessment.py:189 requires other required capabilities completed and excludes findings; :264 gates conversion. Pending, failed, unconfigured, missing, match and suspicion controls never publish. The clear control publishes. Every reviewer case checks layer-one identity before and after. The specialist implementation is byte-identical. |
| 6. Sampler retains returned answers (773) | Accepted C/I. safety_providers.py:996 evaluates `failure.observed` and preserves any adult/violence refusal as a completed partial refusal. Ten independent cases cover same-entry errors, short/extra response counts, a per-image error in an earlier batch and an HTTP failure in a later batch. All refuse. No claim is made for an answer never requested or returned. |

## Verification

**I/reviewer video fixture:** 59 cases, **51 expected controls pass and 8 setup
regressions fail**. The fixture intentionally exits 1 on this source. The baseline
setup-only run exits 0, 8/8 held. The final evidence includes only the corrected
fixture and its results; mocked layer-one reason codes use the existing contract,
and the earlier-batch sampler case actually returns both batches.

**I/image regression:** all **45/45** existing reviewer cases retain their
expected outcomes: 21 boundaries and 24 aggregation cases. The three malformed
controls specifically expect release *with an unchecked marker*. No image
requirement was expanded. 770, 771 and 772 remain source-accepted, fixed-unverified.

**I/supplied worker proofs:** `python3 -I .../proofs/run_worker_proofs.py --ci`
passes **9/9**, including media_policy **29/29**, unchecked_image **25/25** and
unchecked_video **20/20**. These supplied tests omit the embedded RPC7/RPC16
setup errors. All local provider, decoder, extractor and store inputs are mocks
or benign byte stand-ins. No image/video content, actual provider request,
production database or phone was used. Pillow-dependent suites were not run on
this host. No build, installation or gate bypass was needed.

**C/hosted CI: 10/10 required jobs green on this exact source**, actual
`evaluateCi` returns `ok:true`, without exception. Baseline42520962337,
Secret42520962351 and Backend42520962336 completed successfully. Backend
Vitest **4825/4825 in 310 files**; Security **33 disposable-PG17 proof groups**;
worker9/9; legal and frontend green. The nonrequired Public Schema Exposure job
is skipped. Passing CI does not cover or resolve 774. No rerun requested.

**C/legal and boundaries:** actual `assertLegalArtifactIntegrity` passes
**357/357**, `activationAllowed=false`, and the same four pre-activation issues
remain. Source-boundaries receipt confirms unchanged legal manifest, worker
entrypoint/result/specialist files and call-island files. No new migration or
authorization change. No secret found in the delta; normalized diagnostic
codes/counts do not introduce provider credentials or raw annotations into logs.

## Handoff and remaining limits

774 is the only blocking finding in this delta. Server should correct it and
publish one new server-source with exact-head 10/10 CI. Coordinator then routes
the delta re-review before re-assembly; R0265966a must not be treated as containing
V-1. No Android implementation change is requested. Unchanged island acceptance
#2269, backend #2260 and native #2215 carry. No full-client or device verdict.

No pre-existing out-of-scope issue is elevated to a blocker. The sampler remains
supplementary; its existing activation and invocation conditions are unchanged.
Owner deployment, policy selection/held counts, sensitive migrations46/47 and
D-066 runtime checks remain in the release grant. Provider/store facts remain
UNKNOWN until supplied. PhotoDNA/NCMEC remain off pending owner setup. The owner
tests devices on the eventual installed release; no owner acceptance is claimed.

PS-3.01, PS-3.26 and PS-3.11 remain in progress. MAIN UI TOUCHED: none in this delta.
Skills used: none. Existing five untracked paths preserved. Own docs/evidence
commit uses `[skip ci]` on the guarded ios/platform-sweep branch. No production,
environment, email, social, phone or product action.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/imac/context.md @ the docs commit
named in the handoff; source reviewed remains 2548eb28, distinct from that commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-2548eb28.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-2548eb28/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
