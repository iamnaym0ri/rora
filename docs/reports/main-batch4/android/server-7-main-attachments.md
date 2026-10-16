# S7 — Main attachment stages, canonical commit and recovery

2026-10-16. MAIN-B4 / `android-incorporate-server`, execution `android-mvbidens-z8lw9`, causation #166 / `af08f117-5988-457e-bc65-ef9acb73d685`.

Implemented the Main-only C-8.2a transport and connected its saved operations to existing submission handles. **The production release gate remains closed. Current composers keep their legacy send routes, 12,582,912-byte Main/Look Into cap and 10,485,760-byte Hub cap.** No 50 MB release or device acceptance is claimed.

Implementation [`ac54c0b055d3eeacd8fcc5f446cbc8a43f9e0967`](https://github.com/iamnaym0ri/rora/commit/ac54c0b055d3eeacd8fcc5f446cbc8a43f9e0967) includes `483428b6` and changes four runtime files plus two test files. Started clean at `e291d88c4951205ed32ce3142df29b929403cafd`; following checkpoint is documentation/evidence only.

## Consumed contract and activation boundary

Fetched server [`6e4473cf7479849635d1fb70916191b49c46709a`](https://github.com/iamnaym0ri/rora/commit/6e4473cf7479849635d1fb70916191b49c46709a); all seven supplied artifact hashes match. [C-8.2a](https://github.com/iamnaym0ri/rora/blob/6e4473cf7479849635d1fb70916191b49c46709a/docs/reports/main-batch4/contracts.md#c-82a--main-conversation-stages-and-one-message-commit-b4-s12) publishes authenticated Main stage/status and a dedicated commit. Its server implementation and93 isolated tests remain attributed to that exact source, not re-executed as live backend evidence here.

| Request | Client behavior |
| --- | --- |
| POST `/rora/main/messages/threads/:threadId/uploads/:operationId/:slot/status` with `{source}` | Safe read before each file upload; no filename in query string. `stored` must match slot/source and have an unexpired timestamp. `absent`/`reserved` require the original bytes. `published` requires operation lookup. |
| POST same route without `/status` | One multipart `attachment` plus explicit JSON `source`; sequential files, same account/thread/operation/slot. No client storage path or authority claim. |
| POST `/rora/main/messages/send-staged` | One ordered JSON payload after all stages are confirmed. Same `Idempotency-Key`; no multipart commit or `/messages/send` fallback. |
| GET `/rora/main/actions/main_message/:operationId` | Existing authoritative lookup before retry of any prior attempt, and after published/already-committed stage responses. A known result needs neither local files nor an unexpired stage. |
| POST existing action `/cancel` | Explicit cancellation only, retained after release rollback. Local abort/stop never implies server cancellation. |

The target is50,000,000 original bytes per file, three files/150,000,000 selected bytes, and51,048,576 bytes per upload body. These constants match the publication; picker limits and current transport selection are unchanged. Both Main and Look Into retain count3, Hub count1. Documents/audio/HEIC do not gain Main entitlement. Provider GIF metadata stays separate on its existing server path and limits.

`createMainAttachmentActions` defaults `isReleased` to false; the browser singleton supplies no override. Only isolated fixtures inject true. A successful HTTP response cannot enable it. Activating new sends requires a later reviewed source change selecting the dedicated route for Main file submissions, matching backend/operator receipts, and coordinated cap/copy changes. Ordinary Look Into and Hub must use their own forthcoming contracts. No feature flag or production environment value was added.

## Durable identity and failure handling

The adapter uses the existing recovery store and reliable-action engine, with snapshot format `main-staged-v1`. Original Unicode filename, canonical MIME, original size and SHA-256 are retained with ordered slots, target/text/reply/GIF and the existing operation UUID before any network request. File bytes and object URLs are not persisted. The complete selection is checked against current size/count/type/name rules before hashing; files are hashed sequentially. An immutable File's descriptor is cached weakly, and a reselected File must match the original descriptor. There is no new image/video decode or preview allocation.

The reliable engine checkpoints an attempt before the adapter's first status/upload request. That count conservatively includes upload attempts: it ensures every subsequent try consults operation status before any stage retry. A stored response cannot be mistaken for message success. Lost stage responses can recover through status without reselecting files; absent/reserved stages require exact bytes. Published-stage or already-committed responses trigger action lookup. If that lookup fails, the journal remains unknown instead of treating its404 as a definitive first-send refusal.

The original payload/order is never rewritten after dispatch. Source conflicts, expiry, denied access, invalid responses, account changes and stop/cancellation preserve their existing boundaries. Current-account and abort checks run between each asynchronous stage step. A late upload success after stop cannot dispatch the message. Explicit cancel still uses the original operation; stage cleanup remains the server's expiry process. Pending snapshots cannot be overwritten by another draft.

`submissionHandle` selects this engine by explicit staged endpoint or the saved row's staged endpoint. Thus an older conversation handle can reconcile a saved staged row without reconstructing it as legacy multipart. The existing `useReliableSubmissions` list reads live state from the appropriate engine. Existing active handles still prepare/send their original JSON or multipart format. The release-pending error stops the send queue with an unknown outcome rather than scheduling repeated attempts against a closed gate.

The shared reliable-action timer is configurable with its legacy30,000-ms default unchanged. Only the staged adapter uses an870,000-ms whole-pass bound: three240,000-ms uploads, three30,000-ms status reads, and two30,000-ms operation/commit reads. Individual upload requests use240,000ms; receipt/status/commit requests use30,000ms. Local timeout remains an uncertain outcome. Actual duration, memory, proxy/storage and processing performance need release/native verification; these deadlines are not proof of throughput or server cancellation.

## Focused verification

- [Final Node receipt](server-7-delivery-tests.txt): **79/79 pass**. Nineteen new adapter cases and four real non-React `submissionHandle` cases exercise durable checkpointing, sequential three-file/one-message flow, Unicode/type/size/hash rules, gaps/order, original snapshot retention, stored recovery without files, receipt-before-stage recovery, published/missing receipts,404/503 with no fallback, account change, stop/late completion, expiry/malformed replies, rollback and cancellation. The handle tests inject browser singleton dependencies and use the real exported handle functions; they are not mounted UI or physical-phone observations.
- Fifty-six existing recovery, admission, refusal, request-policy and picker cases pass. Both current byte/type/count policies remain unchanged. No broad historical suite was restarted. Earlier successful incremental receipts remain alongside the final79-case receipt; the final refinement adds an explicit30-second operation-read assertion.
- [Four-file ESLint](server-7-delivery-lint.json): zero errors/warnings. No browser rerun was needed for the dormant transport and journal-routing delta; existing preview evidence carries its original limits.
- [Verifier](verify-server-7.mjs) / [receipt](server-7-consumption.json): seven exact source pins, six server runtime hashes, exact contract arithmetic, ten metadata-only current-cap boundaries, source/evidence hashes and112 stable ledger IDs. All311 exact server bindings and306 local bindings match separately, activation false. Server files were read from Git objects; none was merged into this client branch.
- Tests use tiny synthetic Files and injected HTTP/storage answers. No uploaded byte was sent to a real recipient or production API. A mock stored/held answer does not prove backend transaction/storage acceptance, a valid50MB media decode, playback, native memory or recipient delivery.

## Ledger and remaining work

B4-08.5/.6 remain partial. B4-08.7/.8/.10 gain only Main-local adapter and recovery evidence, and B4-08.3 gains original-name transport evidence. No independent-review, installed or owner-accepted column advances. Native selected previews/video/nonempty picker cancellation, valid large-media acceptance and all operator release layers stay open.

Remaining work includes released route/cap selection, ordinary Look Into durable stage/commit/status, Hub limits/constraints, final operator/storage/proxy/worker receipts, independent complete-client review, combined-source builds and both-phone delivery. Assembly must use backend tree `aad5a9d923d6208fab8be0e4abfdb80c475502f4` and shared tree `6b9317fc76cf7f2d6c3bf5934866daac23127f4a` from this consumed server lineage or its authorized successor; never replace it with this client's inherited backend.

Latest consumed iOS remains `d98701fe06de43f4d56baabf79e9126cd99de809`. No build, install, phone/browser access, production request, migration, environment change, deployment or real social action occurred. This is client-progress. Next independent work remains the U12 unrelated-group Look Into persona-display finding, subject to newly validated peer dispatches.
