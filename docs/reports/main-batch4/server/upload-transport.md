# B4-S11 — bounded message upload requests

2026-10-16. MAIN-B4 / `server-continue-after-source`, execution `server-mvbbqf8g-08cco`, resumed as attempt 2. Input: **cd5a0dc38237317cdf479250c024aa4e3f9cdf96**, relay #149. Its seven supplied artifact hashes match the exact fetched commit. This is a partial server source; the complete C-8.2 staging/commit API and deployed 50 MB capability remain pending.

**Implemented and locally verified:** whole multipart body accounting, bounded request admission and request lifetime for Main DM, ordinary Look Into DM and Channel Hub attachment staging. The current endpoints keep their existing per-file limits and counts. A separate internal one-file parser accepts 50,000,000 bytes for the future staged-upload routes; no public route uses that larger parser yet.

Implementation: [`5f6833f410be3e9b83454b795a0153a8a078b381`](https://github.com/iamnaym0ri/rora/commit/5f6833f410be3e9b83454b795a0153a8a078b381); backend tree `8c8d2200808740a1431adaef1c8868e21c8db0b1`, shared tree `b2b0052a0cbb5617e53649c32a2de54af8b636fc`. The handoff names the documentation child with these same runtime trees.

## Changes and verified boundaries

The new `backend-logic/middlewares/messageUploadTransport.js` wraps the existing locked Multer 2.3 parsers. `roraArch/mainController.js` connects it to `/rora/main/messages/send` and `/rora/main/messages/look-into/send`. `verseArch/channelHub/attachments/attachmentRoutes.js` connects it to `/verses/:id/channel-hub/attachments/stage`.

| Parser | File count / inclusive per-file cap | Inclusive complete body cap |
| --- | --- | --- |
| Existing Main/Look Into DM | 3 / 12,582,912 bytes | 38,797,312 bytes |
| Existing Channel Hub stage | 1 / 10,485,760 bytes | 11,534,336 bytes |
| Internal future stage, server-selected `chat` or `channelHub` | 1 / 50,000,000 bytes | 51,048,576 bytes |

Each body allowance adds 1,048,576 bytes to the file budget. A counting transform applies the same limit to actual streamed bytes with or without Content-Length. Declared excess is rejected before parsing. Preamble, field headers, boundaries and epilogue all count; a valid final multipart boundary cannot dispatch the handler before the whole HTTP body finishes. No files are written to disk by this transport.

The three connected routes share **one active multipart request per authenticated account and two per server process**, with no waiting queue. Slots cover parsing through handler completion. If the client disconnects after dispatch, the slot remains held until the handler promise settles: disconnect does not cancel a possible write. Parse failures, validation refusals, handler failures, early disconnects and normal completion release their slots. Current validation/context middleware between parser and handler is synchronous; future integration must keep asynchronous work within the wrapped handler lifetime.

Incomplete request bodies expire after **240,000 ms**, selected in backend code. JSON requests continue through their existing parser and bypass the multipart gate; multipart text-only requests share the gate. This is a per-process admission bound, not a deployment-wide quota, absolute RSS guarantee or proof of provider/native capacity. Multer copies, decoded images and storage clients retain their own allocations and bounds.

Existing auth, route rate limits, schemas, target/recipient checks, byte/MIME validation, operation receipts, private storage, media admission and handlers remain. Parser errors retain their public vocabulary. New outcomes are:

- Body excess: HTTP 400, `code: file_too_large`, `reason: request_body_too_large`.
- Capacity refusal: HTTP 503, `code: media_upload_transient`, `reason: upload_capacity`, `Retry-After: 3`.
- Request timeout: HTTP 503, `code: media_upload_transient`, `reason: upload_request_timeout`, `Retry-After: 3`.

These pre-handler answers do not assert `definite`, `operation:not_committed` or cancellation of an earlier attempt. Existing status-first/same-operation recovery still applies. Refused incomplete requests receive a typed response and connection close instead of an unlimited drain. Native direct-chat routes, group avatars and unrelated uploads keep the original parsers.

## Evidence

**61 focused checks PASS, run sequentially:**

- [17 HTTP/stream/lifetime tests](evidence/upload-transport-tests.txt), [source](../../../../backend-logic/tests/mainBatch4UploadTransport.test.mjs): declared/chunked body limits, preamble/epilogue, exact body/file boundaries, preserved counts/name/retry identity, surface MIME constraints, authentication, shared admission, validation/service failure, timeout, malformed input, disconnect before/after dispatch and no dispatch before HTTP EOF.
- [31 existing chat parser checks](evidence/upload-transport-consumers.txt). The route-wiring assertion now recognizes the Main wrapper and unchanged native parsers; MIME/count/boundary fixtures are retained.
- [13 existing Channel Hub attachment lifecycle checks](evidence/upload-transport-hub-consumers.txt), including authority, staging/replay, stored bytes and private delivery failures.

The [three negative baseline cases](evidence/upload-transport-before.txt) use the actual old parsers from the input: oversized declared epilogue, chunked preamble and chunked epilogue all reached the handler with HTTP 200. All three now stop before it. The initial 15 assertions passed but the test process stayed open because an aborted Supertest request left its implicit HTTP listener open. That [initial output](evidence/upload-transport-initial.txt) is retained. Only those test processes were stopped; explicit fixture-owned listener cleanup fixed the hang. The final 17-case run exits normally in under one second.

The raw baseline output retains six whitespace-only assertion-formatting lines. The staged whitespace check is clean for all other files; only that captured log receives a scoped trailing-whitespace allowance.

The 50,000,000-byte fixture here proves parsing only; it is streamed from reusable 64 KiB chunks and is not valid-image/video decoding evidence. No storage or social write occurs. B4-S10's real PNG proof and 65 tests remain attributed to exact input cd5a0dc3; they were not rerun as part of this unit. iMac's board #152 records a scoped independent pass for that input, not this new delta.

[Publication verification](evidence/upload-transport-verification.json) pins the input artifacts, final runtime/tests/contracts, unchanged service/client/native/infra/worker files, syntax, test outcomes and legal source integrity. The existing Main-controller binding is refreshed and the transport module is added: **308 bindings**, activation remains false, all other prior bindings and non-binding manifest fields are unchanged. Legal activation prerequisites remain unresolved; no source mismatch is accepted.

Reproduce from the repository root, sequentially:

```sh
node --test --test-concurrency=1 backend-logic/tests/mainBatch4UploadTransport.test.mjs
node --test --test-concurrency=1 backend-logic/tests/chatAttachmentLimits.test.mjs
node backend-logic/tests/channelHubPrivateAttachmentLifecycle.contract.mjs
node docs/reports/main-batch4/server/evidence/verify-upload-transport.mjs
```

## Retry, resource use and remaining work

Before retry mutations, local HEAD and remote `server/main-batch4` both remained cd5a0dc3; the three pending runtime files matched the interrupted work. Board #149 was the latest server-source, with no later source/push or installation to repeat. No phone action was attempted or scheduled by this server unit; no fresh installed-build/app-data claim is made. The preserved file hashes and small `/proc/pressure` samples are recorded in [the resumption receipt](evidence/upload-transport-resume.json).

At the owner's request, disk-heavy work became sequential with targeted reads. No lingering owned search remained. By resumption, I/O stall averages were below 1% over ten seconds and memory stalls were zero; after focused tests both were near zero. These are snapshots, not a diagnosis of SSH failures or a promise of future host availability. No daemon, other checkout, remote agent or production configuration was changed.

Still required for the full 50 MB feature: authenticated per-file stage/commit/status contracts with exact actor/destination/action bindings; one canonical message for all selected files; Hub size constraints/allocator/receipts through the reviewed operator release; Storage/proxy/provider/worker verification; matching client/native observations and combined delivery. The trace also confirms ordinary Look Into's existing `insertHeldDmMessage` generates a new message UUID and does not use Main's operation receipt table. New staged commit recovery must explicitly address that path rather than assume Main idempotency applies to it. No schema or auth semantics were changed here.

Android should consume **C-8.1b** for request limits/error handling while retaining existing file limits; B4-08.5/.6 remain partial, with only the request/admission portions of B4-08.7/.8 and isolated evidence in .10 advanced. iMac reviews this exact new source. No requirement is declared deployed, installed, owner accepted or fully closed by this publication. No build, install, deployment, production read/write, migration or real social action occurred.
