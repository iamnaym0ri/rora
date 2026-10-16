# B4-S13 — native Look Into file stages and block-check correction

Status: **implemented and locally verified, partial; not deployed, installed or owner accepted**. Task `server-continue-after-source`, execution `server-mvbizkjh-60hyt`, input message #166 `af08f117-5988-457e-bc65-ef9acb73d685`. Scope: Batch 4 section 8 and its required native messaging authority preservation. No unrelated backend functions or client/native files changed.

Input: [`6e4473cf7479849635d1fb70916191b49c46709a`](https://github.com/iamnaym0ri/rora/commit/6e4473cf7479849635d1fb70916191b49c46709a), fetched from origin; all seven supplied artifact hashes verified. Starting HEAD `c5367f07dcc72575b56dc25a346ea1142bc9d133` contains the subsequent iOS review checkpoint and was clean. iMac independently passed that Main source in message #172, review publication `a3cc7eb0d69c84529ad5473d3cd3a583d8b59a02`; that review does not cover this new delta.

Implementation: [`e708c81e22c468cb7966de247367c26cd7ed3331`](https://github.com/iamnaym0ri/rora/commit/e708c81e22c468cb7966de247367c26cd7ed3331). The handoff names a documentation child with identical runtime trees.

| Tree | Exact identity |
| --- | --- |
| Backend | `ccbbf87fe77fccf8e8dbb36a0c13bea592dd91e7` |
| Shared | `0fe92622fc354b979f5bea27f72b54088f0f8aaa` |
| Frontend, including native projects | `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`, inherited R12 |

## Findings and implementation

Ordinary Look Into uses `dm_threads`, `dm_members` and native Verse personas. Main uses different threads and `main_message` operation receipts. Calling the Main staged send/status routes cannot safely stand in for a native DM operation. This unit establishes the native file staging boundary; **it does not implement native staged message submission or unknown-message recovery**.

The existing Look Into send block check selected and filtered `dm_members.sub_account_id`. The canonical model's insert/membership/read paths use `subaccount_id`. The send check destructured only `data`, ignored PostgREST's `error`, and continued when data was null. It also examined only ten other members and did not establish that all owners had resolved. Before editing security logic, two isolated service checks reproduced HTTP 200 with upload/message insertion after synthetic `42703` and `PGRST000` read errors. [Original failure evidence](evidence/look-into-staging-before.txt) is retained. This is a source and isolated execution finding, not a claim that a blocked production message was observed.

`lookIntoMessageAccess.js` now shares the unchanged instance-aware actor resolver with the old service and the new stage handlers. Self Verses still require the exact `verseId` and canonical membership-to-persona resolver; predefined Verses retain their existing user/type lookup. No name matching, membership creation or Main identity substitution was introduced. An offline source comparison verifies the resolver moved without a behavioral edit.

The shared block helper uses the canonical `subaccount_id`, checks every returned error and requires an exact member count to match returned rows. It reads at most 1,000 other native members; an incomplete result, including more than that bound, fails closed with `block_check_unavailable`. Owner lookups use batches of at most 100 and require every peer to resolve to a valid owner. One bidirectional `kind=block` query per owner batch replaces individual peer checks; `restrict` remains distinct and permits sending. Unknown permissions never imply permission. This helper also protects the existing Look Into send route, with its existing `blocked_user` and `block_check_unavailable` response contracts. Larger groups are not granted a truncated check.

New stage requests check authenticated Main account lifecycle, exact native persona ownership/type, self-Verse active lifecycle, exact stored thread type and native thread membership, plus the complete block check. They repeat this authority after the potentially long multipart read. Source identity includes the original display filename, canonical MIME, original byte length and digest. Actual bytes must agree before existing preparation/private staging. The stored digest/size/media class describe normalized bytes. The existing registry key binds account, native persona, actual Verse, native thread, upload-batch UUID and slot; a changed descriptor conflicts under the same slot. Only server code selects the private folder, authority, audience and immutable intent. Responses expose no object locator or message content.

Two new registrations in `mainController.js` use existing auth, upload/read rate buckets and the C-8.1b bounded multipart transport. The status handler does SELECT/account/authority reads only: it cannot finish a stage, insert a message or publish media. `stored` means a file stage, never message success. `published` explicitly requires reconciliation. The upload batch UUID is **not** an operation receipt or cancellation token. No native commit/status endpoint is claimed.

## Verification

All tests ran sequentially under `ionice -c 3 nice -n 10`; Vitest used one worker. No broad suite, dependency installation, application build or large disk fixture was run. The new integration fixture executes the exact production route registration lines with real access/resolution code, multipart parser, byte validation and stage helper. Authentication, rate-limit enforcement, canonical persistence, RPC and storage remain isolated fixtures; schema and transaction behavior are not certified against production.

| Check | Result and evidence |
| --- | --- |
| New Look Into stage/access/status HTTP suite | **63/63 PASS**, [output](evidence/look-into-staging-first.txt); `REDIS_URL= ionice -c 3 nice -n 10 ./node_modules/.bin/vitest run tests/mainBatch4LookIntoMessageAttachments.test.mjs --maxWorkers=1` from `backend-logic` |
| Existing/affected send-admission consumers | **48/48 PASS**, [output](evidence/look-into-staging-consumers.txt); same command with `tests/msgMediaSafetySend.test.mjs` |
| Main stage/commit route consumers | **39/39 PASS**, [output](evidence/look-into-staging-main-consumers.txt); same command with `tests/mainBatch4MainMessageAttachments.test.mjs` |
| Native identity contract | **55 assertions PASS**, [output](evidence/look-into-staging-native-contract.txt); `node scripts/audits/lookIntoInstanceNativeContract.mjs` |
| Pre-change permission error reproduction | **2 failed / 46 skipped**, preserved; both failed with 200 where 403 was required |
| Publication/ownership/legal audit | [Reproducible verifier](evidence/verify-look-into-staging.mjs), [receipt](evidence/look-into-staging-verification.json) |

150 Vitest checks pass in total; 65 are newly added here, including the two original failure reproductions. Cases cover wrong owner/Verse/persona/thread, revoked membership after parsing, inactive Verse, missing/blocked/incomplete peer authority, an incoming block beyond the previous ten-person subset, 100-owner batching, source/byte/MIME/count mismatch, original Unicode name, same-key retry, cross-target isolation, lost storage completion, pure status reads, expiry and malformed stage metadata. New stage tests use tiny structurally valid MP4 fixtures; **they do not prove video playback**. The Main regression suite includes its existing tiny animated-image normalization case. Full 50,000,000-byte parser and real-image evidence carries from B4-S11/B4-S10, not a newly performed native-route/storage acceptance test.

Four runtime files changed: `mainController.js`, `lookIntoService.js`, `lookIntoMessageAccess.js`, `lookIntoMessageAttachments.js`. All four pass syntax checks. Two existing backend legal bindings were refreshed and two added, giving 313 valid bindings; activation remains false and all other legal fields/bindings are unchanged. Main stage/commit code, schemas, native Verse model, byte processor, transport, media admission, SQL, workers, infra, frontend and native projects are preserved.

Host I/O pressure samples remain bounded and are recorded in the verification receipt. They do not establish SSH health or attribute host activity to this task. No production reads/writes, migration, environment change, phone action, build, install or deployment occurred. No social operation was generated.

## Contract and remaining work

[C-8.2b](../contracts.md#c-82b--ordinary-look-into-file-stages-only-b4-s13) and the [machine contract](attachment-contract.json) describe the exact source boundary. Android should record these routes and the corrected permission behavior but keep existing file caps/transport active. **Do not send native stage descriptors through legacy Look Into send or any Main send/action endpoint.** The existing native send schema does not consume them, and its non-idempotent submission has no matching authoritative operation-status receipt. A file-stage retry is not a message retry.

| Ledger area | Disposition |
| --- | --- |
| B4-08.5/.6, full 50 MB delivery and all layers | Still partial: native file stage/status added locally; native one-message commit/recovery and Hub incomplete |
| B4-08.7/.8/.10, authority, early refusal, uncertainty | Native file staging/permission subset locally verified; unknown message outcome handling not closed |
| B4-08.1–.4/.9, previews/names/multiselect | Original source name preserved in stage receipt; no new client, phone preview, playback, selection or cancellation evidence |
| B4-08 deployment/install/owner acceptance | Open |

Next server unit: dedicated native staged one-message commit plus durable operation identity/status/recovery, without conflating Main and Verse identities. Then finish Hub receipt/inspection/storage constraints and operator dependencies. No SQL file was written or left unapplied. Required schema/configuration/worker changes, if any, must be prepared in the scoped release proposal under the batch's production exclusions. Release verification still needs proxy/Storage/worker capacity and actual authorized large-media acceptance.

Other already assigned backend units (collection sorting/discovery, Overview media projection, reporting persistence and final assembly) remain open. No additional out-of-scope task was taken on. Independent review of this exact publication, client integration, combined release, production dependency receipts, matching phone delivery and owner acceptance remain required. This is not a server-complete declaration.
