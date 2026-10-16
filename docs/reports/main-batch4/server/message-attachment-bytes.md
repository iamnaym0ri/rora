# Message attachment preparation and staging — B4-S10

2026-10-16. MAIN-B4, server continuation of `server-mvauzp2n-ns3ti`, resumed at the owner's direct instruction to finish the interrupted upload work and publish a consumable handoff. Input server-source: **2739c3428e54a94cfb33c2b6cf9633c10a312d5f** (#120). Its seven supplied artifact hashes were reverified. Starting HEAD: `164a42e1f3de293f6e67e5b4d111e3e944f0c9c5`; all 14 unfinished upload files matched the preserved inventory before resuming. Two separate owner-requested relay diagnosis documents were also present and retained.

**Completed locally:** the interrupted message-only byte-processing/private-staging foundation, its real-image proof and a connected decoder queue bound. This is a partial backend publication, not `server-complete`, an enabled 50 MB HTTP upload, deployment receipt or phone release. [C-8.1a](../contracts.md#c-81a--message-attachment-processing-foundation-b4-s10) and the [machine-readable contract](attachment-contract.json) give the exact integration boundary. C-8.2 transport remains the next server unit.

Implementation: [`3a384f2e28111836088c5634d6f200a7b7b3effc`](https://github.com/iamnaym0ri/rora/commit/3a384f2e28111836088c5634d6f200a7b7b3effc). Backend tree `da406ad89401114cd9d9519158e8456dba282563`; shared tree `5281d12d0b6a68ee821d49c1938ef15f102f1e79`. The source handoff binds the following documentation checkpoint, with these same runtime trees.

## Implementation

Four backend runtime files change relative to the input:

| File | Result |
| --- | --- |
| `shared/uploadByteLimits.js` | Server-selected legacy and message byte profiles; message cap 50,000,000 inclusive; decoder input budget 62,914,560. No arbitrary caller/environment limit. |
| `shared/uploadBytes.js` | Explicit message entry point with existing chat/Hub type restrictions; actual-buffer length, profile/MIME-aware preparation cache and image output cap. Legacy entry point stays 12 MiB. |
| `shared/imageUploadWorker.mjs` | Receives only a recognized internal profile, applies its input/output cap and retains dimension/pixel/frame/time/heap constraints and safe re-encoding. |
| `shared/stagedMediaUpload.js` | Explicit message helper reuses private origin verification, reserve/store/finish, typed errors and same-key recovery; existing helper selects the legacy preparer. |

No HTTP parser, route, authentication, recipient/Verse permission, media admission, storage grant, schema, processing worker configuration or message-commit behavior changes. A future route must validate the actor and target and choose all authority fields. The stage result is internal storage evidence, not a message receipt or send permission. Media still needs the established screening/admission path before publication.

The pending code originally kept the one-active/four-waiting decoder count while permitting larger inputs. That could retain up to 250,000,000 input bytes. The resumed change also caps their total at the old 5 × 12 MiB = **62,914,560 bytes**. Busy admission returns existing `image_processing_busy`/503; no extra worker starts. The decoder slot and input reservation are released on process close, including after timeout/output overflow, rather than immediately after requesting SIGKILL. This connected change prevents overlapping killed and replacement decoders.

The budget only covers admitted image-decoder input references. It does not bound request parsing buffers, output/native allocations or all service memory. Request admission/body limits and deployed memory verification remain required before making the larger path callable.

## Verification

**65/65 focused tests PASS after the queue correction:**

- 29 Vitest cases: 11 message-byte cases, 8 private-stage/recovery cases, 5 controlled-process queue cases and 5 existing byte/import-validation cases.
- 36 existing Node consumers: 31 chat parser/type/count boundaries, 4 staged-upload recovery/cleanup cases and 1 operator-import isolation case.

[Exact commands and output](evidence/message-attachment-resumed-tests.txt). The queue tests use controlled child processes and signature-only buffers to establish scheduling/error behavior; they are not media-decoding evidence. The separate tests and proof use the real image worker.

The [standalone proof](evidence/message-attachment-image-proof.mjs) now records the decoder version through `sharp.versions.sharp`; the interrupted run's unsupported package.json lookup is removed. No runtime dependency changed. Its [final receipt](evidence/message-attachment-image-proof.json) binds all four runtime hashes and proves:

- An exactly **50,000,000-byte valid PNG**, including a valid ancillary padding chunk, is fully decoded/re-encoded.
- Normalized PNG is **18,910,244 bytes**, exceeding the old 12 MiB cap; all **3,072 × 2,048 RGB pixels** retain the expected SHA-256.
- The original ancillary payload is discarded; normalized bytes, digest and size agree with the injected stage reservation, stored object and finish call.
- The legacy entry point refuses the same prepared large output. No network call, production storage write or message occurs.

That isolated run prepared the image in 735 ms and measured parent peak RSS 585,040 KiB. The parent retains generated input, expected raw pixels and decoded comparison for assertions; this is not a production throughput/memory guarantee and excludes the disposable worker. No whole-service memory or phone-memory closure is claimed. MP4/PDF boundary fixtures are structural only; valid large-video playback and provider processing remain open.

Historical evidence remains intact: [four selected pre-change failures](evidence/message-attachment-bytes-before.txt), [the initial wrong-runner/GIF-frame fixture failures](evidence/message-attachment-bytes-initial.txt), and the prior [24-test](evidence/message-attachment-bytes-tests.txt), [36-consumer](evidence/message-attachment-bytes-consumers.txt) and [pre-interruption legal](evidence/message-attachment-bytes-legal.json) receipts. The latter legal receipt describes earlier pending hashes, not the final queue correction. Current legal/source evidence is below.

Four raw test-output files retain their captured trailing blank lines. The standard staged whitespace check reports only those `blank-at-eof` notices; the scoped check permits that formatting for these outputs and checks all other changes normally. No test output was trimmed to hide a failure.

Run the publication audit from the repository root:

```sh
node docs/reports/main-batch4/server/evidence/verify-message-attachments.mjs
```

[Current verification](evidence/message-attachment-verification.json) checks seven input artifact pins, final image-proof/runtime hashes, unchanged frontend/infra/worker trees, current/target contract distinctions, test logs and all **307 legal bindings**. Three existing backend source bindings are refreshed and the new byte-policy module is bound; the other 303 prior bindings and all non-binding manifest fields are unchanged. Activation remains false. The existing activation-readiness issues remain deliberate; there is no source-integrity mismatch.

## Remaining upload work and handoff

This publication completes the interrupted foundation unit. To deliver the requested 50 MB feature, server continuation still needs:

1. C-8.2 authenticated one-file staging/one-message commit routes with exact target binding, status-first recovery, whole-request byte accounting, existing counts and aggregate limits. Do not split a multiselect into separate messages.
2. Channel Hub inspection/receipt and database constraint/allocator alignment through the owner's reviewed release process. Existing 10 MiB constraints are unchanged; no migration was written or applied here.
3. Storage-global/private-proxy/provider/worker capacity and configuration verification. Previously read bucket caps alone do not close every layer. No production environment or deployment changes here.
4. Matched client adoption and native selection, preview, filename, cancellation, video and memory observations; then exact combined source, operator dependency receipts and both phone deliveries.

Android should record B4-08.5/.6 as partial, B4-08.7/.8 as locally verified byte/queue/recovery work, and B4-08.10 as valid local-image evidence only. Keep current route limits until implemented C-8.2 and release dependencies exist. iMac should independently review this exact partial server-source. The new `server-source` publication supplies actionable review/contract input; it does not itself prove that remote agents have resumed or remove their other blockers.

The source is based on the current server lineage, retaining earlier Reader/reply/avatar corrections and both completed iOS evidence reviews. No shared client, iOS-native, Android-native, infra, worker, account, phone or production action occurred. Scope is Batch 4 attachment preparation and the queue defect connected to the larger input cap. Unrelated work is deferred.
