# B4-S14 — native submission identity and durable receipt proof

**Internal progress; no new send route or production capability.** Task `server-continue-after-source`, execution `server-mvbkk5lu-yub5i`, input #178 `e95a2c34-638a-40cd-9fd0-f4bba92d3717`. This unit addresses Batch 4 section 8's exact native identity, duplicate prevention and uncertain-send recovery requirements. C-8.2b remains file staging only. All existing client caps and release gates remain in force.

Fetched input [`0e53515ee64ddd0c0135335cfc2b47a028af419f`](https://github.com/iamnaym0ri/rora/commit/0e53515ee64ddd0c0135335cfc2b47a028af419f); all seven supplied artifact hashes match. The managed `server/main-batch4` worktree started clean at that source. Implementation [`b788d16db1e3bcd4f154888e9c23598b283bfec7`](https://github.com/iamnaym0ri/rora/commit/b788d16db1e3bcd4f154888e9c23598b283bfec7); the handoff names a documentation child with identical runtime trees.

| Tree | Identity |
| --- | --- |
| Backend | `fad0cf8dd60da4ed6678c8c5d5bf203ef92ec310` |
| Shared | `5868369e4e177a8a9ae1bdfbfa5943888f201e24` |
| Frontend/native | `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`, unchanged R12 |

## Findings verified before implementation

The current `client_operation_receipts` table accepts three Main operation kinds and a `bigint` result ID. Ordinary Look Into messages have UUID IDs. Applying the exact current receipt-table DDL fragment to disposable PostgreSQL confirms that `verse_dm_message` fails the kind check and a native UUID fails the result-ID type. The Main receipt/cancellation endpoints cannot provide native operation recovery under their existing contract.

Native `mutate_dm_message` in `2026-09-13_protected_conversations.sql` physically deletes a message row. An identifier stored only in that row cannot establish an earlier commit after deletion. A small database counterexample accepts the same deterministic message UUID twice across a delete. A second counterexample commits the message and then fails a separate receipt transaction, leaving a message with no recoverable receipt. Both are expected negative results; neither is a report of production replay or a new change to message deletion.

The existing stage registry records upload state and object identity, not a canonical message result. Its publication trigger can encounter an already-published stage without recording which message operation consumed it. File status cannot replace a durable message receipt. The current receipt retention worker and account-deletion contract cover only the existing Main receipts/tombstones. Native receipt storage must be integrated into both before release.

## Implemented internal foundation

`backend-logic/roraArch/reliability/lookIntoOperationIdentity.js` supplies a strict staged native body schema and two pure helpers. It is not imported by any active router/service and performs no database or network operations.

- `createLookIntoOperation` requires a positive authenticated account ID, a UUID operation ID, a native target already resolved by authority, and one to three distinct staged source slots. It validates exact thread UUID, Verse/template/persona binding and required self-Verse identity. It reuses the existing Look Into text/reply/GIF fields and source MIME/name/50,000,000-byte rules. Unknown attachment URLs, duplicate slots and extra top-level fields are rejected.
- The operation fingerprint uses the existing versioned keyed verifier with a separate `verse_dm_message` context. It binds the actual native persona/Verse/thread, ordered source descriptors, original display filenames, exact untrimmed draft text, reply and optional provider GIF. Object-key ordering and normalized UUID/Verse representations are stable; changes to the request or target conflict with the original receipt.
- The validated body is a detached, deeply frozen snapshot for the eventual commit path. The private body, verifier context and secret are non-enumerable, so serializing the operation object does not copy private draft text or filenames into a receipt/log.
- `checkLookIntoOperationReceipt` matches an already-read, actor/operation-scoped UUID receipt. It recomputes the verifier with the receipt's original key ID, so active-key rotation does not turn an unchanged request into a conflict. Missing old keys or corrupt receipts fail; neither becomes an absent/uncommitted result. A valid receipt yields only committed state, result UUID and creation time. Content projection and current access still require their own checks.
- The helper honors the existing 30-day reliable-action receipt horizon. It rejects expiry at the exact boundary. A missing receipt means only absence of evidence, never permission to retry. A receipt remains committed when the associated content is unavailable or deleted.

No Main operation kinds, schemas, routes, cancellation, retention/deletion policies or native send behavior changed. One new backend legal binding was added; all 314 bindings validate and activation remains false.

## Disposable PostgreSQL proof

[Proof source](../../../../backend-logic/tests/mainBatch4LookIntoOperation.pgproof.mjs), [final result](evidence/look-into-operation-pgproof.json). The existing `tests/helpers/disposablePostgres.mjs` starts an isolated internal network/container using the already-cached PostgreSQL 17.6 image. It refuses an implicit image download. Database data lives in a 128 MiB tmpfs; the helper bounds the container to 1 GiB memory/two CPUs. Both runs removed their own container and network. No existing service/container or production connection was touched.

Ten checks pass:

1. The current Main kind constraint rejects native operations.
2. The current Main result type rejects a native UUID.
3. A message-only UUID can be reinserted after hard deletion: expected counterexample.
4. Separate message/receipt transactions can leave a message without its receipt: expected counterexample.
5. An atomic transaction's late error rolls back both message and receipt.
6. Two tiny concurrent commits under an actor/operation advisory lock produce one message and one receipt, returning the same result.
7. A changed fingerprint conflicts without a second insert.
8. A fresh connection using the isolated `service_role` can read its receipt; `anon` cannot read or call the commit fixture.
9. The independent receipt survives message deletion; replay returns committed/unavailable without recreation.
10. The same operation UUID under a different actor remains a separate namespace.

The `proof_*` tables/function are deliberately small design fixtures, **not production DDL or a deployable commit RPC**. Their `held` flag does not execute Rora's admission machinery. They omit native authorization, stage-claim validation, real encryption/media-reference/moderation triggers, cleanup and account deletion. This is an actual PostgreSQL concurrency/deletion proof of the required persistence shape, not proof of a complete native send transaction. The runtime-role read is local; it is not a production D-066 receipt.

## Verification and host preservation

- Final identity/schema/key-rotation/snapshot checks: **41/41 PASS**, [output](evidence/look-into-operation-identity-final-tests.txt). Command from `backend-logic`: `REDIS_URL= ionice -c 3 nice -n 10 ./node_modules/.bin/vitest run tests/mainBatch4LookIntoOperationIdentity.test.mjs --maxWorkers=1`.
- PostgreSQL design checks: **10/10 PASS**, with final cleanup confirmed and empty stderr. Command: `ionice -c 3 nice -n 10 node backend-logic/tests/mainBatch4LookIntoOperation.pgproof.mjs`. The initial 40-test/10-proof runs preceded the immutable-body refinement and are retained separately; they are not added to the final counts.
- [Offline publication verifier](evidence/verify-look-into-operation-identity.mjs) and [receipt](evidence/look-into-operation-identity-verification.json): exact input pins, runtime syntax/hash, scope preservation, proof provenance, legal bindings and final evidence hashes.
- Tests ran sequentially and at low priority, except the two small concurrent transactions needed for the race proof. No image download, bulk scan, package installation, large file fixture or application build. Bounded I/O pressure samples are in the receipt; they do not establish SSH health or identify the cause of host activity.
- No production read/write, migration, environment change, build/install/deploy, phone interaction or social action. No production migration file was written. The task's explicit production-migration exclusion remains in force; fixture DDL was applied only to the disposable database.

## Next implementation boundary and release dependency

The next native staged send unit must complete the following as one reviewed transaction contract before client adoption:

| Dependency | Required behavior; not implemented by this unit |
| --- | --- |
| Durable UUID receipt store | Actor/operation primary key, versioned request fingerprint, exact native target and canonical UUID result. It must survive individual message deletion; owner purge and bounded retention remain explicit. No raw draft text or original filenames in receipt storage. |
| Atomic native commit | Authenticate/resolve the native target; validate source descriptors and reply; lock the operation and stage rows; check current native authority, exact stage ownership/intent/expiry and one-time consumption; insert one encrypted native message and its complete attachments under the existing admission/reference triggers; write its receipt in the same transaction. Any failed late check rolls back the entire operation. |
| Known-result precedence | Read/verify a prior receipt before requiring old upload stages or fetching a provider GIF. An absent/deleted/hidden result stays committed/unavailable. A conflicting concurrent fingerprint triggers a safe receipt re-read, including verifier-key rotation, never an unexamined resend. |
| Safe operation status | A dedicated native endpoint reads actor-scoped receipt state; message content projection still observes current authority. It performs no commit/finish/retry and cannot reinterpret file-stage state as message state. |
| Existing holds/release | Keep content/admission/visibility rules and release outbox effects. Do not emit recipient events or report delivery merely because the message was inserted under a hold. |
| Compatibility | Dedicated staged send route requiring the original operation UUID and ordered descriptors. C-8.2b upload batch UUID must bind to that same operation. No fallback to legacy send or Main recovery/cancellation. Existing native multipart remains unchanged. |
| Deployment/privacy guard | Prepare the exact native store/RPC, retention and account-purge changes as a scoped operator release proposal. Complete a realistic transaction rehearsal and actual runtime-identity read before claiming deployment readiness. Fail closed on a missing required schema. |

No HTTP C-8.2c contract is published yet. Native transaction/store/status integration, Hub upload layers, worker/storage/proxy dependencies and real large-media acceptance remain open. Catalog/sorting, Overview projection, reporting, combined assembly, independent review, deployment verification and phone delivery remain assigned Batch 4 work. This checkpoint adds no unrelated task or native cancellation feature.

Ledger disposition: B4-08.5/.6 remain partial; B4-08.7/.8/.10 gain internal identity and isolated database-design evidence only. Do not mark native staged send, installed recovery or full 50 MB delivery fixed. Publish this as `server-progress`; Android/iMac continue to treat #178 as the latest consumable server-source until the next complete contract set is ready.
