# B4-S09 — attachment limits, parser boundary and C-8.1

Date: 2026-10-16 UTC. Task: `server-continue-after-source`, execution `server-mvatsvw9-jpeu7`. Scope: requirement 8's upload limits and connected preservation rules. This is a **partial server-source**. It does not establish 50 MB support, server completion, deployment, installed behavior or owner acceptance.

The current chat parser accepted one byte beyond its declared maximum because both the application and locked Multer 2.3 added headroom. That boundary is corrected and locally verified. The rest of this unit publishes an exact target contract and a source/live discrepancy inventory: raising only the client or parser limit would still fail byte validation, Channel Hub schema checks and worker screening.

## Source and scope

Input publication [99b30458b3574cf52412f2976a231bba22259b4c](https://github.com/iamnaym0ri/rora/commit/99b30458b3574cf52412f2976a231bba22259b4c) was fetched from origin. Its five supplied artifacts match their SHA256 values. The managed branch started clean at `3e055ba17b0f9c299222700528fb30bc70678c02`, preserving the subsequent independent iOS review.

Implementation: [b833dbdb462cc622fdb4cca3a68bc159527d3942](https://github.com/iamnaym0ri/rora/commit/b833dbdb462cc622fdb4cca3a68bc159527d3942). Backend tree: `712fc6fe00b52a9da43b64e9a01651e84bb6fda6`. The sole runtime change is [multer.js](../../../../backend-logic/middlewares/multer.js). Frontend tree remains `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`; shared remains `e60586eaf14175d12d0a8b3f01cfa9ce32d4cf1f`. Native, infra and worker trees are unchanged. Prior backend corrections and legal bindings are preserved.

The [offline verifier](evidence/verify-attachment-limits.mjs) records 32 runtime source hashes, exact trees, dependency versions, input hashes and receipt digests in [attachment-limits-verification.json](evidence/attachment-limits-verification.json). Its checks establish source/receipt consistency, not a new upload capability.

## Exact target for client preparation

[C-8.1](../contracts.md#c-81--attachment-byte-count-and-transport-target-b4-s09) and [attachment-contract.json](attachment-contract.json) use **decimal MB: 50 MB = 50,000,000 bytes, inclusive**. A 50,000,001-byte selected file must be rejected before preview decoding, multipart allocation or server processing. This target has not replaced the current production limits.

| Surface | Current inclusive maximum per file | Preserved file count | Target per file | Target aggregate selected-file bytes |
| --- | ---: | ---: | ---: | ---: |
| Main DMs and ordinary Look Into Verse DMs | 12,582,912 | 3 | 50,000,000 | 150,000,000 |
| Look Into Channel Hub composer | 10,485,760 | 1 | 50,000,000 | 50,000,000 |

MIME allowlists stay unchanged. DMs take JPEG/JPG, PNG, WebP, GIF, MP4, WebM and QuickTime. Channel Hub takes JPEG, PNG, WebP, GIF, PDF and plain text; it does not currently offer video. Work discussion adapters without attachment capability gain no upload permission through this contract. HEIC refusal, MIME normalization, signature/byte inspection and safe filenames remain required. Existing optional provider GIF import is separate from the selected-file budget and retains its 12,582,912-byte fetch cap and admission rules.

The target transport is **one file per HTTP upload request**, one upload at a time per composer, then one canonical message commit referencing all verified stages. Maximum total multipart body is 51,048,576 bytes: the 50,000,000-byte file plus at most 1,048,576 bytes of multipart/field overhead. Enforce that body bound even without `Content-Length`; do not infer it from a file-count limit. The target upload-specific client timeout is 240,000 ms. Ordinary API timeouts and commit/status recovery remain separate. A timeout after dispatch is uncertain state, not proof of cancellation.

**No new stage route, signing endpoint, request payload or receipt is published here.** C-8.2 must implement those contracts before Android changes the DM transport. Do not split one intended message into three sends, or bypass the current pipeline with direct storage credentials. Prepare previews, exact constants and validation together; a deliverable client must not promise the larger size before the matching backend/schema/configuration receipt exists.

## Concrete parser correction

Both the lockfile and installed dependencies are Multer **2.3.0**, Busboy **1.6.0**. Multer's `lib/make-middleware.js` clones the supplied limits and adds one byte to Busboy's `fileSize`. The old application code also supplied `CHAT_ATTACHMENT_LIMITS.fileSize + 1`, so a 12,582,913-byte chat file reached the service despite the documented 12,582,912-byte ceiling. Shared byte preparation later refused it; no successful oversized storage write is inferred.

The application now passes the maximum itself. The existing 31-case chat suite reproduced the defect at the parser boundary and passes after the change. The accepted maximum remains 12,582,912 bytes. Shared Main/Look Into/native DM/chat parser consumers receive the same correction; route fields, counts, MIME lists, authentication, rate limits, message signatures, error mapping and recovery are unchanged. Group avatars, resources, posts and Verse creation retain their existing limits.

An initial diagnostic expected Channel Hub's exact 10 MiB boundary to fail based on older Busboy behavior. It actually passes with locked Multer 2.3. That failed expectation is retained as an **audit assumption corrected by evidence**, not a product failure or fix. Channel Hub's current parser accepts 10,485,760 and rejects 10,485,761 bytes.

## Layer inventory and remaining changes

Paths below are relative to the repository root. All cited runtime bytes are pinned in the offline receipt.

| Layer / actual path | Current behavior and consequence | Remaining work for 50 MB |
| --- | --- | --- |
| `rora-frontend/src/main/messages/lib/attachmentTypes.js` | Shared picker validation: DM 3 × 12 MiB; Hub 1 × 10 MiB. Checks size before making a draft. Closed type lists. | Apply exact target with matching delivery dependencies; keep original display filenames and clear rejection. |
| `MessageComposer.jsx`, `platform/NativeFileInput.jsx`, `capacitor.config.ts` | `multiple` already reaches the OS/browser picker. iOS chooser forwards files with an account/generation guard. Capacitor HTTP bridge is disabled; chosen files use browser File/FormData, not a full-file base64 bridge. | Preserve multiselect/cancellation; verify actual large local selections and native memory/preview behavior on both phones. No native bridge-size claim from source alone. |
| `MessagesSection.jsx`, `messageNormalize.js` | Per-file checks, count clipping and blob revocation on removal/context changes already exist. Draft URLs are image-only; selected video previews remain client work. The existing DM send body contains all selected files. | Compact image/video previews, resource cleanup and bounded per-file staging without discarding selected files or uncertain drafts. |
| `blocks/features/channel-hub/runtime/send/reliableSendController.js` | A second independent 10 MiB client validator and `Attachment exceeds 10 MiB` message exist. Commit timeout defaults to 30 seconds; staging uses its transport. | Update the independent validator/message, retain the one-file/action/target binding and status-first recovery. |
| `src/axios.jsx` and `reliableSendTransport.js` | Default API timeout 12 seconds, environment override clamped to 3–60 seconds. No existing large-upload timeout override in these call sites. Hub already stages one multipart file and commits separately. | A bounded upload-specific timeout; preserve ordinary API/commit behavior and treat transport loss truthfully. |
| `backend-logic/roraArch/mainController.js` | POST `/rora/main/messages/send` and `/rora/main/messages/look-into/send` use `uploadChat.array("attachments", 3)`. Main has its existing message rate bucket; Look Into keeps its existing route/mutation controls. | Bounded target-authorized per-file stage/commit contracts, without accepting arbitrary owner/object references. |
| `middlewares/multer.js`, `server.js` | Memory storage, current chat cap 12 MiB, 3 files, 24 fields, 30 parts. Hub 10 MiB, 1 file, 5 fields, 7 parts. JSON parser's `2mb` is not the multipart cap. No explicit whole-multipart byte counter exists. | Enforce both file and whole-request limits before expensive work, including streamed/chunked bodies; avoid buffering 150 MB at once. |
| `verseArch/verseController.js` | Native `/verses/dm/message` and `/verses/chat/send` share `uploadChat`; group-avatar handling also references the chat constant. | Scope the future larger upload capability; do not silently widen unrelated upload surfaces by changing one global constant. |
| `roraArch/services/messagingService.js`, `lookIntoService.js` | Main stages all supplied files with `Promise.all`; ordinary Look Into uploads sequentially within the same request. Both create one canonical held/admitted message, preserve `originalname`, and can import the optional provider GIF. | Sequential per-file HTTP uploads and exact stage-to-message authority/payload binding; retain a single message commit and durable uncertainty. |
| `shared/mediaUpload.js`, `stagedMediaUpload.js` | Server-controlled private object path, original authority, `reserve_media_upload_v1`, digest/size/MIME binding, write verification and ambiguous-write handling. No client upload-signing endpoint on these paths. | Reuse the existing storage/admission guarantees; publish any client-stage transport explicitly. |
| `shared/uploadBytes.js`, `imageUploadWorker.mjs` | Independent 12 MiB input/output bounds. Images use an isolated worker: 32 × 1024 × 1024 pixels, 8,192-pixel axes, 100 pages, 8-second decoder timeout, 12-second parent timeout, 128 MiB child heap, one active job plus four queued. Non-image formats receive existing byte validation. | Scope higher byte budgets to these messages and verify memory/work bounds; retain pixel/frame/time controls and truthful processing refusal. Do not globally widen avatar/resource processing. |
| Channel Hub `attachmentRoutes.js`, `attachmentInspection.js`, `attachmentSchemas.js`, `attachmentService.js` | Authenticated, rate-limited one-file stage route, version 1/actionKey/room/channel/ordinal 0. Independent 10 MiB parser, pre/post byte inspections and stage-receipt schema; shared preparation also has 12 MiB. | Raise all relevant message byte checks together; preserve exact target authority, digest equality, ordinal/count, replay identity and verified receipt. |
| Channel Hub `privateAttachmentStorage.js` | Private configured bucket; server uploads, downloads and verifies bytes. Its signing method signs **reads**, TTL 120 seconds bounded to 30–300. | No upload entitlement can be inferred from a read URL. Preserve current byte authority and original filenames in the descriptor. |
| Live Channel Hub schema | Both `channel_hub_attachment_stages` and `channel_hub_message_attachments` constrain `size_bytes` to 1–10,485,760. Allocator independently requires the same range. | Two named size constraints and the allocator guard need a reviewed, coordinated schema change. No migration file or SQL change was written/applied here. |
| Live generic upload schema | `media_upload_stages` checks nonnegative size; `reserve_media_upload_v1` checks size/digest/identity without a 12 MiB upper bound. | Preserve reservation identity; the source validators remain authoritative. No generic schema size expansion identified. |
| Storage buckets | Runtime configuration points to private `rora-media` and private `channel-hub-attachments`; both bucket maxima are 52,428,800 bytes. Main types are images/MP4/WebM/QuickTime; Hub provider MIME setting is null. | The bucket values already exceed 50,000,000. Global Storage/proxy limits remain unverified. A null provider MIME filter does not broaden the Hub API allowlist. |
| `embed-worker/safety_providers.py` | Object screening read default 12 MiB; 20-second protected streaming fetch checks declared and streamed bytes. Video inline default 12 MiB, code clamp up to 64 MiB. Over-limit/failed evidence remains held, never silently allowed. | Operator-reviewed read/inline limits and real bounded provider-path verification. Existing default is inferred from deployed source plus absent configured overrides, not a running-process read. |
| `embed-worker/media_rendition.py`, `video_probe.py` | Vision request budget 8 MiB; rendition/frame/pixel bounds and 512 MiB video-probe address-space bound are separate processing limits. | Preserve these controls. A larger uploaded object must not imply a 50 MB Vision request or disabled inspection. |
| `platform/attachmentTransfer.js` | Existing 128 MiB download/export bound is above the target. It is not an upload path. | No increase indicated by this audit; native preview/export memory remains an observation requirement. |

### Proxy and provider limits

The anonymous API health response identifies Cloudflare and a Railway edge. The configured Cloudflare plan and zone upload setting are unknown. Cloudflare documents request maxima of 100 MB for Free/Pro, 200 MB for Business and up to 5 GB for Enterprise; the zone owner may set a lower value. Three selected 50 MB files in one multipart request therefore cannot be assumed to pass the deployed proxy. One-file requests avoid depending on a 150 MB body, but the actual zone setting still requires verification. [Cloudflare HTTP 413 documentation](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/4xx-client-error/error-413/).

Railway documents a five-minute request-body upload limit, fifteen minutes for a transferring request and five minutes of inactivity. Its listed specifications do not establish a numeric body ceiling for this deployment. The target four-minute client upload timeout leaves a bounded transport window; it is not measured mobile throughput. [Railway public networking specifications](https://docs.railway.com/networking/public-networking/specs-and-limits).

Rora's Video Intelligence path submits inline base64. A 50,000,000-byte clip becomes 66,666,668 base64 bytes before JSON overhead. General video limits do not prove this inline request envelope is accepted. Provider-path verification remains necessary; no real provider submission or worker wake was made. [Video Intelligence quotas and limits](https://docs.cloud.google.com/video-intelligence/quotas).

## Read-only production evidence

[Collector](evidence/attachment-limits-audit.mjs), [receipt](evidence/attachment-limits-live.json), captured at `2026-10-16T10:47:39.674Z`:

- Railway status and configured service variables were read. Raw configuration remained in process memory; only allowlisted bucket names and numeric limit settings were emitted. The incomplete local credential file did not determine the Hub bucket: live API configuration explicitly selects `channel-hub-attachments`.
- A repeatable-read **READ ONLY** transaction under runtime `service_role` read bucket/catalog metadata and executed bounded `SELECT 1 LIMIT 1` against all three relevant tables. All three runtime reads passed, with SELECT privilege and RLS enabled. No account, session, membership, message, notification or moderation row was changed.
- The receipt records two live Hub size constraints, ordinal constraints, the MIME check and hashes/byte guards of three live functions. It does not assert a newly migrated schema.
- API deployment remains `4d2327da-13f7-48a8-9759-23fa5f62a704`; health is 200/ok at `79b56524cfd64e52d574a683a9f42fef4a7175e9`.
- Worker deployment `c5a9faa0-9c95-45aa-b745-e8fbeb3be624` is recorded as SLEEPING, source `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`. That exact commit was fetched; the three inspected worker files match the managed source bytes. Relevant configured numeric overrides are absent. This is configuration/source evidence, not an inspection of the running worker environment.

Unknowns are explicit: global Storage `FILE_SIZE_LIMIT`, private proxy settings, Cloudflare zone upload setting, provider inline acceptance, valid 50 MB decode/memory behavior, full deployed upload/admission throughput and native large-file previews. No production upload or application session was used to fill those gaps.

## Focused verification and retained history

| Check | Result | Evidence |
| --- | --- | --- |
| Existing chat parser contract before change | 30/31; N+1 erroneously accepted | [before](evidence/attachment-chat-existing-before.txt) |
| Initial Hub-boundary diagnostic | 5/6; exact 10 MiB passed contrary to the initial expectation | [initial assumption](evidence/attachment-limits-initial-assumption.txt) |
| Existing chat 31 + six independent-layer fixtures | **37/37 PASS** after correction | [TAP](evidence/attachment-limits-tests.txt), [six fixtures](evidence/attachment-limits-baseline.test.mjs) |
| Existing byte preparation/real image processing tests | **5/5 PASS** | [Vitest](evidence/attachment-byte-tests.txt) |
| Existing client attachment contract tests | **9/9 PASS** | [TAP](evidence/attachment-client-contract-tests.txt) |
| Source/receipt audit | **12 checks PASS**, 32 source hashes | [offline receipt](evidence/attachment-limits-verification.json) |
| Legal artifact integrity | **306 bindings PASS**, activationAllowed=false | [legal receipt](evidence/attachment-limits-legal.json) |

The 51 focused passing tests use local fixtures. Synthetic 50 MB buffers prove that independent current layers refuse the target; they do not prove valid 50 MB media acceptance. Existing byte-processing fixtures cover actual bounded image decoding, orientation/privacy treatment, transparency and GIF handling. Test receipts have trailing whitespace/blank EOF lines normalized; assertions, failures and results are retained. No file was sent to a real recipient. The modified parser path has no legal binding; the manifest is unchanged. Existing legal activation/readiness prerequisites remain unresolved, with no source mismatch.

Reproduce locally from the repository root:

```sh
node --test --test-reporter=tap --test-concurrency=1 backend-logic/tests/chatAttachmentLimits.test.mjs docs/reports/main-batch4/server/evidence/attachment-limits-baseline.test.mjs
node --test --test-reporter=tap rora-frontend/src/main/contracts/attachmentTypes.test.mjs
node docs/reports/main-batch4/server/evidence/verify-attachment-limits.mjs
```

Run `node_modules/.bin/vitest run tests/uploadBytes.test.mjs` from `backend-logic`. The live collector is separate and requires existing read-only credential access; the offline verifier does not contact production. Syntax and whitespace checks pass.

## Release dependencies and next unit

**Fixed in source, locally verified:** duplicate chat parser headroom only. **Partially completed:** exact 50 MB target, full source-path inventory, bounded live catalog/configuration audit and early client contract. **Deferred to following implementation units:** per-file staging/commit/body limits, scoped byte preparation, Hub schema/receipt changes, worker/proxy configuration verification and client/native delivery. **Corrected audit mismatch:** Hub's current exact 10 MiB boundary already works; the local credential file's absent Hub bucket was not a missing production setting.

Android ledger mapping: B4-08.5/.6 receive the target contract and partial layer audit, with implementation gaps open. B4-08.7/.8 receive only the existing-limit preservation and early parser-boundary correction proved here. B4-08.10 receives isolated local verification; native preview observations remain separate. B4-08.1/.2/.3/.4/.9 are client/native work with current server filename/type/count behavior documented. No requirement is marked deployed, installed, owner-accepted or completely fixed by this unit.

The later combined release proposal must bind concrete reviewed code, schema and operator configuration together. Candidate schema scope is the two named Hub `size_bytes` checks and allocator maximum; retain RLS, grants, ordinal zero, targets and replay/digest checks. Candidate worker configuration scope is `RORA_SCAN_MAX_INLINE_BYTES=50000000` and `RORA_VIDEO_INLINE_MAX_BYTES=50000000`, conditional on provider/work verification; no other processing budget is widened by implication. Bucket enlargement is not indicated by the current bucket metadata. Storage global/proxy and Cloudflare settings require a bounded operator receipt before claiming complete coverage.

No migration is left unapplied: none was authored. No environment variable, worker, production deployment or phone was changed. The complete proposal must specify ordering, isolated boundary/failure validation, source/legal checks, health verification and rollback. Any later narrowing of live size constraints must first account for larger persisted rows; it cannot be treated as an automatically safe rollback. Until that proposal and dependency receipt exist, the owner deployment gate remains unsatisfied.

Android can consume C-8.1 for validators, compact previews, original filenames, multiselect/cancel preservation and its ledger. It must wait for C-8.2's actual transport/receipt contract before adopting new endpoints, and keep deployment/installed acceptance open. iMac reviews this exact partial source and its evidence limits. Server continues the upload implementation and remaining backend units; ordering, catalog/discovery, Overview media and reporting are not closed by this report.
