# S6 — bounded upload transport contract consumption

2026-10-16. MAIN-B4 / `android-incorporate-server`, execution `android-mvbhi430-zpok7`, causation #156 / `15bdb1c9-4a74-46e5-bdaf-e139098a5e28`.

Implemented truthful presentation for the server's new multipart request failures. **Current file caps, counts, MIME rules, routes and timeouts remain active.** This is `client-progress`, not 50 MB delivery or a complete client candidate.

Implementation [`a68d692bb6d586d37a6194676f12375ae8661d9a`](https://github.com/iamnaym0ri/rora/commit/a68d692bb6d586d37a6194676f12375ae8661d9a) changes two runtime files and adds six focused fixture cases. The following checkpoint contains documentation/evidence only. Started clean at `e8c85a47f8292d510b580e2e02b9d6919cab3fee` on `android/main-batch4`.

## Exact source and contract

Fetched server [`01c4f7f4a50853fb8a18b7d4c9849cc7d1e2f98e`](https://github.com/iamnaym0ri/rora/commit/01c4f7f4a50853fb8a18b7d4c9849cc7d1e2f98e). All seven supplied artifact hashes match. The [consumption receipt](server-6-consumption.json) and [offline verifier](verify-server-6.mjs) bind the source, limits, client changes and test outputs. This source includes C-8.1a processing and C-8.1b transport since previously consumed `2739c342`; no backend files were copied or merged into this client branch.

| Existing multipart route | Files | Inclusive bytes per file | Inclusive complete body bytes |
| --- | ---: | ---: | ---: |
| `/rora/main/messages/send` | 3 | 12,582,912 | 38,797,312 |
| `/rora/main/messages/look-into/send` | 3 | 12,582,912 | 38,797,312 |
| `/verses/:id/channel-hub/attachments/stage` | 1 | 10,485,760 | 11,534,336 |

The server adds 1,048,576 bytes to each selected-file budget for the whole multipart envelope. Preamble, epilogue and streamed bytes count. One active multipart request per authenticated account and two per process share a zero-length waiting queue. The request-body deadline is 240,000 ms; the slot remains held through handler completion after disconnect. JSON requests bypass this gate. These are server implementation claims verified by the server's isolated tests, not production observations by Android.

The target remains **50,000,000 bytes per file inclusive**, with a future one-file request body cap of 51,048,576, three selected DM files or one Hub file, and sequential uploads before one message commit. C-8.1a provides internal processing/staging; C-8.1b provides its internal parser. Neither publishes a new callable 50 MB stage/commit/status route. No client timeout was raised to infer an entitlement from an internal parser.

## Client correction

`platform/reliableSendPolicy.js` now distinguishes the exact HTTP 400 / `file_too_large` / `request_body_too_large` tuple from a per-file rejection. The user sees “This message is too large to send.” instead of a false claim that one attachment exceeds 12 MB. Existing per-file wording remains tied to the current cap.

The Main send queue supplies the saved journal state when classifying that refusal. A first refused POST is safely clearable under the existing contract; a later refusal cannot disprove an earlier commit. An uncertain journal stays “Not confirmed”, including after a resumed queue resets its local attempt counter. This correction changes presentation and stopping behavior for the new body-limit reason; it does not change operation identity, status reads, journal persistence or cancellation semantics.

HTTP 503 / `media_upload_transient` with `upload_capacity` or `upload_request_timeout` keeps bounded retry handling, including `Retry-After: 3`, and unknown outcome when the retry budget ends. Existing reliable actions perform a status GET before another POST. The comments previously claiming every transient proved that nothing was stored were corrected.

Ordinary Look Into uses the same exact-tuple explanation for body excess and advises checking the conversation after busy/timeout answers. It retains the draft and selected files and does not automatically resubmit. **Its existing send route still lacks Main's operation receipt protocol.** C-8.2 must provide the target-bound staging/commit/status contract before that recovery path can be implemented; no endpoint or receipt was invented here. Main native work discussions remain on U11's separate canonical controller.

Channel Hub already classifies these 503 responses as ambiguous, retryable staging failures. Its controller requires an explicit retry with the existing action identity. This unit changes no Hub transport or receipt validator and does not add an automatic stage retry or message send. The server's `Retry-After` scheduling for the future transport remains part of C-8.2 adoption; no claim of a new Hub cooldown is made here.

## Verification

- [Focused policy/journal/picker tests](server-6-tests.txt): **41/41 pass**, including six new isolated cases. Actual recovery store/actions verify first versus later rejection, retained payload and operation ID, resumed attempt count, status-before-retry and a recovered receipt without another POST. The Hub transport fixture checks ambiguous failure, exact action/name fields and no automatic request replay. No recipient exists and no network call leaves the injected client.
- [Existing Hub attachment controller/transport suite](server-6-hub-tests.txt): **7/7 pass**. [ESLint](server-6-lint.json): three changed JS/JSX/test files, zero errors/warnings.
- [Before receipt](server-6-before.txt): three passes and three failures retained. Two demonstrate the old wrong body-size copy and incorrect later-refusal label; one records the absent new explanation helper. Text receipts use LF line endings; whitespace-only assertion separators were normalized. No failed assertion is omitted.
- Offline verifier checks all seven input artifacts, three server runtime hashes, current client limits/counts/MIMEs, complete-body arithmetic, ten metadata-only file boundaries and three Hub receipt boundaries. It verifies all **308** exact server source bindings through read-only Git objects and all **306** bindings in this client tree, with activation false in both. The different counts reflect unmerged server processing/transport modules; server assembly must retain them. All **112** ledger IDs remain.
- Backend/native/shared/infrastructure are unchanged. Current byte validators, shared recovery engine, Hub controller/transport/receipt contract and existing preview implementation are unchanged. No browser rerun is needed for this error-presentation/journal decision delta; U6/U11 browser evidence carries with its original limits.

The server's 61 transport/consumer checks and earlier 65 processing checks remain attributed to its exact publications. Its streamed 50 MB parser fixture proves parsing, not media decode. The earlier local valid PNG proof remains local/injected storage evidence, not production acceptance. No backend suite, native test, live request, upload, build, install, migration, environment change, deployment or real social action occurred in this task.

## Ledger and remaining dependencies

B4-08.5/.6 remain partial. B4-08.7/.8 now include the published request/admission bounds and narrowly verified client error/recovery behavior. B4-08.10 gains isolated fixtures only. No installed, independent client review or owner-accepted column advances.

Still required: C-8.2 authenticated target/action-bound stage/commit/status routes for Main and ordinary Look Into, one canonical message per selection, matched client adoption, Hub constraints/allocator/receipt limits, operator storage/proxy/worker/provider verification, combined release receipts, and actual native selected-image/video/50 MB memory observations. No request counter or proxy setting was installed in the client.

Latest consumed server is `01c4f7f4a50853fb8a18b7d4c9849cc7d1e2f98e`, backend tree `8c8d2200808740a1431adaef1c8868e21c8db0b1`, shared tree `b2b0052a0cbb5617e53649c32a2de54af8b636fc`. Latest consumed iOS remains `d3a0d724f4cd57ed95fe189487e43922aed11acb`. Final assembly must preserve that server lineage instead of this client's inherited backend. C-8.2 blocks larger-upload activation but does not block independent client work. Next independent unit is remaining Messages tab-list position, subject to validated dispatches.
