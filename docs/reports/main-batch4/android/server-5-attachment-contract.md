# S5 — attachment target contract and current client boundaries

2026-10-16. Task `android-incorporate-server`, execution `android-mvauzotr-nqs4d`.

**No runtime change needed for this partial contract.** C-8.1 leaves the accepted client/server limits and routes unchanged. Its50MB target is now recorded exactly; enabling it requires C-8.2 plus the matched release dependencies. This is a documentation/evidence `client-progress` checkpoint, not a50MB candidate or release. It updates the mandatory ledger while preserving the current client runtime.

## Exact input

Clean start/current runtime `35a2ed5d6592a0562ae0509e0213ddbef739d27d`, `android/main-batch4`. Fetched exact server [`2739c3428e54a94cfb33c2b6cf9633c10a312d5f`](https://github.com/iamnaym0ri/rora/commit/2739c3428e54a94cfb33c2b6cf9633c10a312d5f), #120 / `31214e71-d61f-41aa-9b6a-3270edcc8d0a`. All seven supplied artifact hashes match. [Consumption receipt](server-5-consumption.json), [verifier](verify-server-5.mjs), [exact machine contract](https://github.com/iamnaym0ri/rora/blob/2739c3428e54a94cfb33c2b6cf9633c10a312d5f/docs/reports/main-batch4/server/attachment-contract.json), [server layer inventory](https://github.com/iamnaym0ri/rora/blob/2739c3428e54a94cfb33c2b6cf9633c10a312d5f/docs/reports/main-batch4/server/attachment-limits.md).

The only new runtime delta since consumed server99b30458 is `backend-logic/middlewares/multer.js`: it removes duplicate parser headroom under locked Multer2.3. The intended chat maximum remains12,582,912 bytes inclusive. Its new backend tree is `712fc6fe00b52a9da43b64e9a01651e84bb6fda6`. No client adaptation is needed to that correction: the current client already rejects12,582,913. The server's51 local tests and read-only live audit remain attributed server evidence, not rerun backend/production verification by Android.

## Exact target and current behavior

| Client surface | Current inclusive bytes/file | Preserved count | Current selected-file upper bound | C-8.1 target bytes/file | Target selected-file aggregate |
| --- | ---: | ---: | ---: | ---: | ---: |
| Main and ordinary Look Into DMs |12,582,912|3|37,748,736|50,000,000|150,000,000|
| Look Into Channel Hub |10,485,760|1|10,485,760|50,000,000|50,000,000|

The target uses **decimal MB**,1MB=1,000,000 bytes.50,000,000 is inclusive;50,000,001 must be refused before preview decoding or multipart allocation. Current upper bounds above follow from existing per-file/count rules; they are not a separately implemented whole-HTTP-request counter.

DM MIME list remains JPEG/JPG, PNG, WebP, GIF, MP4, WebM and QuickTime. Channel Hub remains JPEG, PNG, WebP, GIF, PDF and plain text, count1, with no video. No new attachment capability for work discussion adapters. Existing provider GIF import is separate from selected files/count/budget and retains its12,582,912-byte server-fetch limit and admission rules. HEIC refusal, byte/signature validation, original names and authority stay unchanged.

The target transport uses one file per HTTP upload, one active upload per composer, max multipart body51,048,576 bytes including1,048,576 overhead, and upload-specific timeout240,000ms. All verified stages feed **one canonical message commit**. These are design boundaries, not published callable endpoints. Ordinary API/commit timeouts remain separate. A timeout is not cancellation or evidence that the server did nothing; exact operation/target/payload and status-first recovery must survive it.

## Client adoption points for C-8.2

| Source | Current finding | Coordinated next change |
| --- | --- | --- |
| `main/messages/lib/attachmentTypes.js` | Actual exported limits/counts/MIMEs match C-8.1's **current** values. Size check precedes creating a draft. | Change exact threshold with the complete route/receipt implementation; explicitly enforce aggregate selected bytes without counting provider GIF as a selected file. |
| Same file, `attachmentNotice` | Existing display divides by MiB and labels the rounded result MB. A naive future constant change to50,000,000 would display48MB. | Use the target's decimal50MB wording together with its byte threshold. Current12/10MiB enforcement remains; existing imprecise labels are not claimed fixed here. |
| `MessagesSection.jsx` | Selection validates before `makeComposerDraft`, clips to surface count and keeps previous selections on empty picker result. DMs still use existing multipart sends. | Adopt the actual C-8.2 staging/payload contract; preserve selected Files, canonical operation identity and one-message semantics. Do not invent a signing endpoint or split files into messages. |
| `messageNormalize.js`, `AttachmentPicker.jsx`, `MessageComposer.jsx`, `platform/NativeFileInput.jsx` | U6 already supplies local image/video object URLs, compact previews/playback controls, original document names and cleanup; `multiple` remains. | Preserve these behaviors; actual50MB/multiple selection memory and native playback still need observation. The server's R12-based inventory statement that draft URLs are image-only predates U6; it is not a regression in this client. |
| Channel `reliableSendController.js` | Independent10MiB validator and error copy; one file and bound action/target. | Raise its own limit with the matched transport/server changes; preserve durable uncertain staging and selected-file reselection rules. |
| Channel `contracts/sendRetryContract.js` | A separate client receipt check rejects sizeBytes above10,485,760. | Raise the verified receipt bound along with server receipt/schema guards. Updating the picker/controller alone is insufficient. |
| Channel `reliableSendTransport.js`, DM transport and Axios call sites | Existing staging/commit behavior, ordinary timeouts and status-first recovery. No new route or240-second override installed. | Apply upload-only timeout/accounting to C-8.2's exact routes, preserving other requests and uncertainty behavior. |

The existing image/video preview correction is unchanged; its [U6 evidence](unit-6-attachments.md) carries without a repeated browser run. Chromium local video playback passed there; Windows WebKit blob-video playback remained unresolved even in a plain video element, and neither phone's selected preview/memory behavior was certified.

## Local verification

- Existing [picker/type contract tests](server-5-picker-tests.txt):9/9 pass. These compare the current client with this branch's inherited backend policy; the additional verifier directly compares current exports with the newly fetched C-8.1 JSON.
- Existing [Channel reliable-attachment controller/transport suite](server-5-hub-tests.txt):7/7 pass, including early validation, identity-bound stage/commit and recovery boundaries.
- Offline [consumption verifier](verify-server-5.mjs): all seven source artifact hashes; exact target arithmetic; current count/MIME/limit equality; ten metadata-only file boundaries (N−1,N,N+1,50,000,000,50,000,001 for each surface); three Hub receipt-size boundaries; unchanged runtime;306 legal bindings with activation=false;112 ledger IDs preserved.
- Exactly-at-current-limit files/receipts remain accepted. N+1 and both target-size file probes remain refused at current limits. No large byte buffer, valid50MB media decode, upload or server processing was performed; these checks establish current rejection, not future acceptance.
- Runtime, native files, backend and shared legal manifest unchanged. Documentation whitespace check passes. No build, install, browser/phone access, production request, migration, environment change or real social action.

## Partial status and release dependencies

B4-08.5/.6 receive C-8.1's exact target and partial full-layer inventory, with implementation pending. B4-08.7/.8 receive only current-limit preservation and the server's locally verified parser correction; this does not widen byte processing. B4-08.10 records local contract checks, not installed acceptance. U6's limited preview/name/multiselect/cancellation evidence remains separate; no section8 completion or owner acceptance is claimed.

Before delivering larger uploads, require C-8.2 implemented routes/receipts, bounded body accounting including absent Content-Length, scoped byte preparation and image-worker work/memory evidence, Hub receipt/inspection plus both schema constraints and allocator, and the operator's matching storage/proxy/worker/provider dependency receipts. Server read-only bucket values52,428,800 already exceed the decimal target; global limits and provider-path acceptance remain unverified. No changes to those layers were authorized or attempted in this client task.

This branch keeps inherited backend42a5b36b. Final assembly must use current server lineage, including tree712fc6fe and prior backend legal bindings. Do not build/deliver this progress checkpoint as a combined release. Latest consumed server is2739c342; latest consumed iOS remainsb52f3731. C-8.2 is a dependency for larger uploads, not a blocker to independent shared-client units. Next independent work remains comments coverage/focus and Messages history, subject to validated dispatches.
