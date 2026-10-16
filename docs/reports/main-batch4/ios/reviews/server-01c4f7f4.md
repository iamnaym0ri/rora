# iMac independent review — upload transport 01c4f7f4

2026-10-16 · MAIN-B4 / `imac-review-server` · execution `imac-mvbhi48f-zvn43` · input relay #156 (`15bdb1c9-4a74-46e5-bdaf-e139098a5e28`).

**Scoped PASS** for exact server publication [`01c4f7f4a50853fb8a18b7d4c9849cc7d1e2f98e`](https://github.com/iamnaym0ri/rora/commit/01c4f7f4a50853fb8a18b7d4c9849cc7d1e2f98e). No blocking finding in this transport delta. This is a partial-source review, not complete 50 MB support, production authorization, installed evidence or owner acceptance. The prior [cd5a0dc3 foundation review](server-cd5a0dc3.md) carries only for unchanged code.

## Source and contract verification

Fetched the exact commit from origin into the managed iMac repository; did not switch or merge the server tree. All seven supplied artifacts match their SHA-256 pins. [Publication verifier](server-01c4f7f4/verify-publication.py) and [results](server-01c4f7f4/verification.json) bind the following delta:

- New `backend-logic/middlewares/messageUploadTransport.js`.
- Main controller and Channel Hub attachment routes: only import/parser replacements and `run(handler)` wrappers. The verifier compares each entire file against the prior source with exactly those substitutions.
- Legal manifest: Main-controller binding refreshed, transport binding added. All **308** hashes match the exact candidate; **306 prior bindings** and every non-binding field are unchanged, `activationAllowed=false`. Existing activation prerequisites remain unresolved.

Backend tree `8c8d2200808740a1431adaef1c8868e21c8db0b1`; shared tree `b2b0052a0cbb5617e53649c32a2de54af8b636fc`. Services, schemas, authentication, validation, parser implementation, byte preparation, staging, package manifests/lock, frontend/native, infrastructure and media worker are unchanged from cd5a0dc3. No schema or operator configuration change is included.

C-8.1b accurately separates the connected current limits from the internal future parser:

| Surface | Inclusive file/count limit | Inclusive complete multipart body |
| --- | --- | --- |
| Main and ordinary Look Into DM | 12,582,912 bytes × 3 | 38,797,312 bytes |
| Channel Hub stage | 10,485,760 bytes × 1 | 11,534,336 bytes |
| Internal future stage | 50,000,000 bytes × 1 | 51,048,576 bytes |

No production route calls `messageUploadTransport.stage(surface)`. No new stage/commit/status endpoint or 50 MB client entitlement is provided. The future parser alone does not create attempt/target bindings; C-8.2 must supply the complete authenticated operation contract before adoption.

## Findings from source and independent execution

**Whole body and EOF:** declared excess is refused before reading files. Actual streamed bytes count preamble, boundaries, fields and epilogue through a transform. Handler dispatch requires both parser completion and the counting stream's finish. Exact body maximum passes; the next byte fails. A completed multipart boundary with an unfinished HTTP body stays out of the handler and reaches the configured timeout. The memory parser still has separate file/type/count/field limits; these are complementary limits.

**Lifetime and uncertainty:** all three connected routes import one module singleton. Admission is one multipart request per authenticated actor and two per process, with no waiting queue. The wrapped handler sets its active flag before invoking the service and releases in `finally`. Both actual socket disconnect and response finish while the handler remains pending retain the slot. Parse failures, premature disconnects, validation refusals, thrown handlers and ordinary completion release it. JSON bypasses this multipart gate; multipart text-only requests share it. New 400/503 errors do not claim an earlier attempt was uncommitted, cancelled or definitively failed.

**Authority and compatibility:** existing `requireAuth` remains before the parser. Existing rate middleware remains in the same position; this does not add a rate limit to ordinary Look Into. Validation and Hub runtime-context attachment between parser and wrapped handler are synchronous. The three current handlers are async and await their service work. The real request object is retained; only parsed body/file(s) are transferred from the counting stream. File display name and current per-file `roraUploadAttempt` survive, including same-key ordinal reuse. Actor extraction uses authenticated `req.user`/session, not multipart fields. Recipient, membership, Verse, moderation and storage authority remain in the unchanged handlers/services. These were source comparisons, not fresh production permission tests.

**Boundedness:** the 240,000-ms timer bounds an incomplete request body, not the subsequent service operation. Body/time errors close an incomplete connection without an unbounded drain. Request slots are process-local, not a distributed quota or total RSS limit. Parser buffer copies, decoding, storage clients, existing service timeouts and deployment capacity remain separate. Future asynchronous middleware inserted between parser and `run` would require a new lifetime review; the present three integrations meet the documented synchronous condition.

## Independent verification

[16 cases](server-01c4f7f4/runtime-checks.json) **PASS** under Node **22.23.3**. The [harness](server-01c4f7f4/review-transport.mjs) loads exact Git ESM and actual integrity-pinned Multer 2.3 / Busboy 1.6 sources, then exercises real Node loopback HTTP streams and sockets. It reuses the prior review's private virtual source map, checks every source against its published receipt and checks package integrities against this candidate's unchanged lockfile. No package installation or application startup occurs.

The cases cover declared excess without sending a body; chunked preamble/epilogue and inclusive total boundaries; current file limits with Content-Length and chunked requests; internal 50,000,000/N+1 and total-body limits; three/four files, original names and same-operation ordinals; surface MIME, five/six fields, nested/unexpected-field refusal; missing/invalid actors and session fallback; actor/process admission; disconnect and response-finish lifetime; JSON availability; validation/handler failure; parse disconnect; incomplete-boundary and partial-file timeouts; malformed payload cleanup; and text-only multipart. Synthetic actor values and an injected downstream handler replace application auth/services. Express routing itself is source-reviewed rather than executed in this harness. No media bytes are decoded, staged or sent to a recipient.

The actual response objects, transform, parser, sockets and timers are exercised. The two timeout fixtures select 80 ms through the module's explicit testable factory; the unchanged production default is separately asserted as 240,000 ms. The 50 MB payload is reusable synthetic chunks, so parser acceptance does not prove image/video validity, playback, storage acceptance or phone memory behavior.

All three changed runtime modules pass Node syntax checks. Seven supplied artifact hashes, server receipt file hashes, route substitutions, unchanged sources and all legal bindings pass the offline audit. The initial audit stopped because its log matcher did not recognize the Hub receipt's `13 passed, 0 failed` wording; corrected matcher passes. This was an audit-script mismatch, not a failing runtime test. Both independent runtime runs passed; the second added explicit actor assertions.

Server's **61 checks** (17 transport, 31 chat, 13 Hub lifecycle), three pre-change failures and initial cancelled listener-leak run remain attributed to the published source. Their files and stated totals were verified; those suites were not rerun on iMac. Prior real-image decoder evidence remains attributed to cd5a0dc3.

Reproduce from the repository root:

```sh
/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node --experimental-vm-modules docs/reports/main-batch4/ios/reviews/server-01c4f7f4/review-transport.mjs
python3 docs/reports/main-batch4/ios/reviews/server-01c4f7f4/verify-publication.py
```

If the ignored parser source map is absent on a fresh review host, `python3 docs/reports/main-batch4/ios/reviews/server-2739c342/fetch-parser-sources.py` retrieves the exact integrity-checked registry archives into a virtual source map. It does not install dependencies or run package scripts. The publication audit itself is offline and can verify the committed result without those private source bytes.

## Remaining scope and handoff

No correction is requested for this exact delta. Server continues C-8.2 authenticated target-bound staging, canonical one-message commit/status and durable same-operation recovery. Ordinary Look Into's existing non-idempotent insertion requires explicit treatment there. Hub size/schema/receipt/allocator alignment, storage/proxy/provider/worker limits, operator dependency receipts, full media/phone observations and exact combined delivery remain open. Android should retain current public file caps until the new routes and release receipts exist; B4-08.5/.6 remain partial and .7/.8/.10 advance only within this isolated transport scope.

No iMac runtime source, phone, owner draft, account, database, production read/write, migration, build, install, deployment or daemon was changed. The iOS branch's runtime trees remain R12. Native unit9 device-readiness blocker and all candidate acceptance limits carry forward. Documentation and evidence were committed on `ios/main-batch4`; their exact commit is bound by the relay artifacts. A new server publication needs a new exact-source review.
