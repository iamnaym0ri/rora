# MAIN-B4 independent iMac review — server cd5a0dc3

**Verdict: scoped PASS for exact partial server-source `cd5a0dc38237317cdf479250c024aa4e3f9cdf96`. No blocking finding in the message preparation/staging foundation or C-8.1a.** This does not clear complete 50 MB support, deployment, a release proposal or phone delivery.

Task `imac-review-server`, execution `imac-mvbbqf5a-7i2m7`, causation `179c01e6-7ea6-4f6e-b7d2-204533b64956` (#149), 2026-10-16. Started clean at `d3a0d724f4cd57ed95fe189487e43922aed11acb` on the managed iMac branch. Fetched the exact server commit; all seven supplied artifact hashes match. No branch-tip substitution or server-code checkout was used.

## Reviewed delta and contracts

Relative to reviewed `2739c342`, runtime changes are confined to `uploadByteLimits.js`, `uploadBytes.js`, `imageUploadWorker.mjs` and `stagedMediaUpload.js`, plus four corresponding legal source bindings. Backend tree is `da406ad89401114cd9d9519158e8456dba282563`; shared tree is `5281d12d0b6a68ee821d49c1938ef15f102f1e79`. Frontend/iOS, infra, worker, scripts and backend dependency manifests remain unchanged. No route, authentication, permission, parser, schema or production configuration changes are present.

The new entry points select a fixed internal message profile of **50,000,000 actual Buffer bytes inclusive**. Only `chat` and `channelHub` are accepted surfaces, with their existing MIME rules. The legacy entry point remains **12,582,912 bytes**. Surface checks precede the preparation cache, and cache reuse additionally requires the same buffer identity, normalized MIME and profile. Caller-supplied size/profile/maxBytes fields cannot widen the legacy limit. The cache assumes prepared buffers are not subsequently mutated in place; these changes do not introduce a content-hash cache.

Source search finds no runtime caller of the message helpers outside their two defining/shared modules. Current HTTP routes therefore retain their earlier limits, including Hub's 10 MiB restrictions. C-8.1a correctly describes an internal foundation. C-8.2, whole-request byte accounting, authenticated target-bound transport, aggregate/count enforcement and operator dependencies remain pending. Android must not enable larger sends from this publication alone.

## Decoder admission and lifecycle

One active decoder and at most four waiting jobs now share a **62,914,560-byte admitted input budget** across legacy and message profiles. Admission occurs before queueing/spawning. The input reservation and active slot survive timeout or excess output until the child closes. Late output after refusal is ignored, and unsuccessful/empty closes remain failures.

Waiting for `close` is appropriate for avoiding overlap: Node documents it as following process termination and stdio closure, including after a failed-spawn error; requesting termination alone is not completion. [Node 22 child-process documentation](https://nodejs.org/download/release/v22.23.0/docs/api/child_process.html#event-close). The tests below control these events and do not measure OS signal delivery or actual decoder termination time.

The worker receives a recognized profile rather than an arbitrary numeric budget. Its input and normalized output use that cap. The remaining decoding policy is unchanged: format validation, 8,192px axes, 33,554,432 total pixels, 100 frames, APNG refusal, 8-second decoder timeout, 12-second parent timer, 128 MiB V8 heap setting and existing re-encoding/metadata handling. Neither the V8 setting nor admitted input bytes cap all native allocations, HTTP buffers, normalized output or whole-service RSS. The server report explicitly retains those limits.

## Staging authority and recovery

The new staging wrapper selects the message preparer and then uses the same reserve/store/finish implementation as legacy staging. Everything after preparation, including cleanup, is byte-identical to the prior reviewed source. It checks a positive owner and private origin, hashes prepared bytes, uploads without overwrite, reconciles an uncertain storage response against the existing object's digest, and finishes the same reservation. Conflicts and permanent storage refusals do not report success.

Actor, surface, destination, authority and audience are still **trusted caller inputs**. The helper does not independently authorize a recipient/Verse or create a message. Future routes must derive these fields from authenticated context and retain the existing screening/admission path. This is an explicit contract boundary, not a newly exposed public grant. The isolated storage fixture below cannot certify actual RPC grants or live database behavior.

## Independent verification

[Runtime harness](server-cd5a0dc3/review-runtime.mjs), [16-case receipt](server-cd5a0dc3/runtime-checks.json). The harness evaluates immutable candidate ESM through a VM, using its real media-class, signature and typed-error modules. Only child processes/timers and the registry/storage client are controlled. No dependency installation or application node_modules change was needed.

| Boundary | Result |
| --- | --- |
| Actual structural video bytes at N−1/N/N+1 | First two accepted and actual size restored; N+1 refused before decoding. This is not playable-video proof. |
| Legacy and surface isolation | Exact 12 MiB stays accepted; larger cached message bytes still refused by legacy; Hub documents do not become chat attachments; unknown surfaces and changed MIME/replaced buffers are refused. |
| Shared queue | Mixed legacy/message inputs fill exactly 62,914,560 bytes; the next image is busy. Small inputs retain the one-active/four-waiting limit. |
| Failure lifecycle | Timeout and excess output do not release the slot before close. Late output, failed spawn, synchronous spawn throw, empty close and nonzero close do not produce false success; subsequent work can proceed. |
| Prepared stage | Normalized output above 12 MiB is bound to the same digest/size in reservation, storage and result. Its bytes are controlled output, not a decoded-image claim. |
| Recovery/refusal | Lost upload/finish responses reuse the object; changed payload/conflicting stored bytes refuse without overwrite. Invalid owner/type/size, public bucket, expired reservation, provider413 and decoder busy produce appropriate failures. |

**16/16 independent isolated cases PASS** on local Node22.23.3. This does not rerun the server's Node24.14.1/Sharp0.35.4 decoder environment. Reproduce from the repository root:

```sh
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node --experimental-vm-modules --no-warnings docs/reports/main-batch4/ios/reviews/server-cd5a0dc3/review-runtime.mjs
python3 docs/reports/main-batch4/ios/reviews/server-cd5a0dc3/verify-publication.py
```

The [offline publication audit](server-cd5a0dc3/verify-publication.py) passes seven input pins, ancestry, exact runtime delta/callers, source hashes, contract arithmetic, four runtime syntax checks and **307/307 legal source hashes**. Three existing bindings are refreshed, one new module is bound and 303 prior bindings remain unchanged. All other manifest fields are identical; activation stays false. [Verification receipt](server-cd5a0dc3/verification.json).

## Attributed evidence and remaining work

I inspected and hash-verified the server's 65-case log and real-image fixture/proof. Its valid 50,000,000-byte PNG uses an ancillary padding chunk, normalizes to 18,910,244 bytes, and compares all 3,072×2,048 RGB pixels before injecting normalized bytes into a private-stage fixture. The proof binds the four current runtime hashes. It reports parent peak RSS585,040 KiB while retaining fixture and comparison buffers, explicitly excluding the decoder and any production-memory guarantee. **That real decode and the server suite were not rerun on this iMac.** Synthetic video/PDF fixtures do not establish playback/rendering.

C-8.2 transport, Channel Hub inspection/receipt/schema alignment, storage-global/proxy/provider/worker capacity, deployment receipts and native preview/memory/playback observations remain open. The current source contains no new or unapplied migration. Prior scoped backend reviews carry only for unchanged code. No production credentials, live API/storage, phone, real social action, build, install, migration or deploy was used in this review.

Server may carry this exact foundation forward and continue the remaining upload unit. No correction is requested for this delta. This verdict supplies `server-review` only, not `server-complete` or release clearance.
