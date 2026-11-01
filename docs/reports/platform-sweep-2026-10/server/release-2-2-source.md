# Release 2.2 server source (in progress): the final readiness round

- **Task chain:** `server-contract-request` (exec `server-mvx10ydv-jnymf`, input android #1603 `release22-contract-request.json` @ `391f0d4f`, sha256 `52154676…`), then `server-fix-continue` turns. PLATFORM-SWEEP r3, 31 Oct–1 Nov 2026.
- **Branch and base:** `server/platform-sweep-22`, from the 2.1 release-source **R2.1 `78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd`** (#1608), never earlier.
  - `server/platform-sweep-r` is NOT moved: the owner's 2.1 grant P0 requires its head to be R2.1. The 2.2 assembly merges this branch onto the R branch after the 2.1 receipt lands there.
  - Full CI (vitest, Security Node Suites, Legal) runs only on `*-r` branches. The final 2.2 server-source head is therefore pushed as `server/platform-sweep-22-r` too, so its exact head gets the full run. The work-in-progress pushes here run only Baseline Checks and Secret Scan (Actions minutes, #225).
- **Nothing is deployed or applied.** No production read or write, no variable, no email.
- Criteria (pinned 28 Oct 2026):
  - OWASP ASVS 5.0.0 L2 (V15.4 safe concurrency, V8 authorization);
  - the batch migration rules (data-preserving rollback);
  - the owner's CS-6 addendum (30 Oct) and the coordinator's release 2.2 note.

## Scope (coordinator note for this round) and state

| # | Item | State on this branch |
|---|---|---|
| 1a | **FAST-REFRESH-PHASE6-PATH** (android #1603) | **done** (§1) |
| 1b | **CS6-HUB-RELEASE-RECEIPT** (android #1603) | **done**: contract `cs6-hub-receipt-2026-11-01.1`, route and tests (§2) |
| 1c | **CS6-ROOM-RETRY** (android #1603) | **done**: contract **`cs6-room-retry-2026-11-01.2`** (code-generated examples), database layer (migration 22, proof 23/23) and API (§4, §4.1) |
| 1d | **CS6-PRESEND-1** (android #1603) | **done**: contract **`cs6-presend-2026-11-01.2`** (§4.2, §4.3). Part A (stage on selection with the existing stage routes, L1 at stage) is live behaviour. Part B (the L2 prescreen of a stored stage: migration 23, the API enqueue, the worker lane) is built and goes live with the 2.2 grant |
| 2 | CS-6 item 5, the rolling re-scan (first full pass OFF until the owner approves it in the 2.2 grant) | open |
| 3 | PS-OPS-INFRA-036: the off-site copy to R2 `offsite-backups` as data-host grant steps, plus the website-only backup wording (LEGAL-SLIP-1) | open |
| 4 | **PS-SEC-DB-063** (directive after #1604) | **done** (§3) |

## 1. FAST-REFRESH-PHASE6-PATH

- **Why:** android's #1561 Fast Refresh fix moves the unchanged `useVerseLeave` body from `commandPanelAudienceSections.jsx` into `commands/pages/useVerseLeave.js`. Phase 6's source assertion read only the old file: android saw 38/39.
- **Change** (`backend-logic/tests/commandPanelPhase6.contract.mjs`, test "recipe opt-out cannot suppress the audience shell or Exit"): the Leave POST (`axios.post("/rora/main/verses/leave"`) and its confirmation (`confirmDestructive(VERSE_LIFECYCLE_ACTION.VERSE_LEAVE`) pass in either shape:
  - **old:** both in the audience file;
  - **new:** both in `useVerseLeave.js`, which must also `export default function useVerseLeave(` and keep the canonical-owner exclusion (`!actor?.hasStanding || actor?.isCanonicalOwner`), AND the audience file must import it from `../../commands/pages/useVerseLeave.js` and call `= useVerseLeave({`.
- **Not relaxed:** in the new shape, four mutations must each fail: no POST in the hook; no owner exclusion; no import; no call. Every operator opt-out, audience Exit, canonical-owner and lifecycle (Archive) assertion is unchanged.
- **Proof:**
  - on the server tree (R's client, old shape): **39/39**;
  - combined with android `391f0d4f`'s `rora-frontend` (new shape): **39/39**, and the full `test:command-panel-phase6` script passes (authority 51/51);
  - negative control: the old test on the same combined tree gives **38/39**, reproducing android's finding.

## 2. CS6-HUB-RELEASE-RECEIPT

- **Contract:** `docs/reports/platform-sweep-2026-10/server/contracts/cs6-hub-receipt-contract.json`, version **`cs6-hub-receipt-2026-11-01.1`**. It holds 23 examples, each produced by the code (the test fails if any example differs; `UPDATE_CONTRACT_FIXTURES=1` regenerates them).
- **Route:** `GET /verses/:verseId/channel-hub/messages/send-receipts/:actionKey?roomId=&channelId=`.
  - Behind `requireAuth`, its own rate limit (120 a minute, key `vchat-receipt`) and `attachVerseRuntimeContext`; `Cache-Control: no-store`.
  - Code: `verseArch/channelHub/send/sendReceiptLookup.js`; handler `createReceiptLookupHandler` in `reliableSendHandler.js`; route in `reliableSendRoutes.js`.
- **It is read-only:** no write, no screening, no send or replay. The test asserts zero writes.
  - It reads `channel_hub_send_receipts` by (caller, verse, actionKey), which is the same row a POST replay returns, and that message's attachments.
  - When there is no receipt, it reads the caller's own `held_texts` record (scope `channel_hub:<verseId>`).
  - If that record says released, it reads the receipt once more, so a release that commits between the two reads answers `committed`.
- **No migration, no new table.**
- **Authority:**
  - the Channel Hub chat authority with `action: "read"` for (verse, room, channel);
  - an active `channel_hub` recipe instance (otherwise 404);
  - account scope (another account's action reads as `not_received`);
  - target scope (409 `CHANNEL_HUB_RECEIPT_TARGET_MISMATCH`);
  - persona scope (409 `CHANNEL_HUB_RECEIPT_SCOPE_MISMATCH`).
- **States:**
  - `committed`: carries `receipt`, the canonical `channelHubReliableSendReceiptSchema` with status `duplicate` and `replayed: true`, exactly as a POST replay of the action gives;
  - `committed_unavailable`: written, but the message was deleted afterwards (the receipt is deleted with it, `2026-09-13_protected_conversations.sql:349`);
  - `held` (with `deliveryUnconfirmed`); `cancelled`; `refused` (refused, release failed or expired); `unknown` (unresolved);
  - `not_received`: the **only** state with `exactReplayAllowed: true`, and only for the same actionKey and payload. A client that already holds a known-hold or committed record treats it as unknown.
- **Errors:** 400 invalid; 401; 403/404 chat authority; 404 not a Channel Hub; 409 target or persona; 429; 503 `CHANNEL_HUB_RECEIPT_TEMPORARY_FAILURE` when a read fails (unknown; never resend).
- **Tests:** `tests/cs6HubReceiptLookup.test.mjs` **8/8**:
  - contract examples equal the code;
  - the receipt passes the reliable-send schema, with attachments in message order;
  - only `not_received` allows a replay;
  - zero writes;
  - the read authority and account scope;
  - typed errors;
  - the handler (no-store, mapping, 503, 401);
  - the route wiring (GET, `requireAuth`, rate limit, no text gate).
- **Android's fixtures map** to the examples. Its reload, disk-flush and already-removed cases are client-side: the lookup is repeatable and read-only.

## 3. PS-SEC-DB-063 (P2): lock-first in the rollbacks of 01, 04, 06, 11, 12 and 13

- **Defect** (the PS-SEC-DB-721 pattern): each rollback checked a table was empty in a `DO` block before its first lock, which came at `DROP TABLE`. A write still uncommitted was invisible to the guard; the DROP waited for it, then dropped the committed row with the table.
- **Fix** (rollback files only; nothing applies live):
  - `BEGIN;` becomes **`BEGIN ISOLATION LEVEL READ COMMITTED;`**;
  - right after `SET LOCAL lock_timeout = '5s';`, a marked block (`-- PS-SEC-DB-063 lock-first: begin/end`) locks every table the guard reads, if it exists (`to_regclass`, as the guard), `IN ACCESS EXCLUSIVE MODE`, held to COMMIT.
  - **Why the isolation clause:** a `DO` block takes a snapshot when it starts, so under a repeatable-read session default the transaction snapshot would predate the locks. Control B proves that clause is load-bearing.
  - **Why `to_regclass`:** a plain `LOCK TABLE` would turn the guards' tolerance of absent tables into an error. A second run behaves exactly as before.

| Rollback | Locked tables | sha256 R2.1 → now |
|---|---|---|
| `…_01_known_content_evidence` | `child_safety_known_content_evidence`, `child_safety_evidence_access_log`, `child_safety_cases` | `30d050b2…` → **`9a59dfe7…75be1`** |
| `…_04_known_content_pending` | `child_safety_known_content_pending` | `cedabaaf…` → **`e03f68c8…8fca`** |
| `…_06_takedown_requests` | `takedown_requests`, `takedown_removal_runs`, `takedown_removal_work`, `takedown_removal_hashes` | `3adaea79…` → **`23109a1d…5cbf`** |
| `…_11_held_texts` | `held_texts` | `ae34d544…` → **`0d40852b…b9c4`** |
| `…_12_parent_links` | `parent_links`, `parent_link_events` | `87884055…` → **`0b519d5c…ecbd9`** |
| `…_13_parent_controls` | `parent_link_controls`, `account_usage_days`, `account_usage_sessions` | `e979ea95…` → **`99432442…1b22`** |

- **Proof:** `tests/rollbackLockFirst.pgproof.mjs` (new; disposable `postgres:17`; added to CI Security Node Suites) gives **33/33**. It runs the exact files, each against the minimal schema it needs (every other object it touches is `IF EXISTS`; 13 needs `rora_main_settings` for a restored function's return type, and the reverter session has `check_function_bodies = off`). Three connections, one synthetic row. Per rollback:
  1. the lock block follows the `BEGIN ISOLATION LEVEL READ COMMITTED` line and precedes the guard, and every `EXISTS (SELECT 1 FROM public.x` in the guard is locked;
  2. a write in flight when the exact file starts, under a read-committed and then a repeatable-read session default: the rollback waits, the write commits, the rollback refuses `P0001` with its own message, and the table and row are kept;
  3. control A, without the lock block (the 2.1 order): the committed row is dropped with the table;
  4. control B (01, 06, 11): the lock block with a plain `BEGIN` under a repeatable-read session also loses the row;
  5. an empty table rolls back, and a second run gives the same outcome as the 2.1 order.
- **Negative control** (`evidence/release-2-2/rollback-lock-first-negative-control.txt`): the same proof on R2.1's six files. **All six step-2 races fail with "the rollback must refuse"**, so the committed row is lost, which is 063 reproduced. Steps 1, 3 and 5 fail as expected (no markers); control B passes there (the old files lose the row).
- **The existing proofs still pass** with the new files: `childSafetyL1Evidence` 28 (01, 04), `takedownRequests` 16, `heldTexts` 20, `parentLinks` 19, `parentControls` 30.

## 4. CS6-ROOM-RETRY (chunk 2): contract shape and the database layer

- **No existing equivalent for native rooms.** The Hub reliable send requires an active `channel_hub` recipe. Migration 20 already defines the room Retry as a NEW send (the client deletes the failed copy), but the legacy `POST /verses/chat/send` has no operation identity: a lost reply can create a second copy, and the client can't prove the replacement exists before deleting the original.
- **Design:** make the legacy room send opt-in reliable, with the same `Idempotency-Key` pattern Main messages, posts and comments use (`roraArch/reliability/operationIdentity.js`). It gets its own receipt table, because `client_operation_receipts.result_id` is `bigint` and room message ids are `uuid`. A Retry is a new keyed send carrying `replacesMessageId`. The database enforces at most one replacement per failed original.
- **Contract:** `contracts/cs6-room-retry-contract.json`, version **`cs6-room-retry-2026-11-01.1`**, SHAPE FIXED. It covers:
  - the send header, the `replacesMessageId` body field and the fingerprint (body fields plus each file's SHA-256);
  - created and replayed answers; held (202); the conflict, cancel, expired and committed-unavailable codes; the replacement refusals;
  - `GET /verses/chat/operations/:operationId` (committed, held, authoritative `operation_not_found`, cancelled, unknown 503);
  - `POST .../cancel`;
  - the client rules (store before send; flush the receipt before deleting the original; never resend on unknown).
  The code-generated response examples come with the API chunk, as `.2`.
- **Migration 22** (`PLATFORM_SWEEP_2026-11-01_22_verse_chat_operations.sql`, sha256 **`1cba01a1…6aaf`**; rollback **`82564c22…e286`**). One transaction, `BEGIN ISOLATION LEVEL READ COMMITTED`, `lock_timeout 5s`, additive:
  - `verse_chat_operation_receipts` (PK (user_id, operation_id); UNIQUE message_id; **UNIQUE replaces_message_id**);
  - `verse_chat_operation_tombstones`;
  - both RLS-on, service_role SELECT and DELETE (reads and the retention prune), no INSERT; rows are written only by the definer trigger and the cancel function;
  - three NULLABLE columns on `verse_chat_messages` (catalog only): `client_operation_id`, `client_request_hash`, `replaces_message_id`;
  - BEFORE INSERT `a_verse_chat_operation_guard`: the advisory lock, the tombstone check (RMS10), and for a replacement, under FOR UPDATE on the original: exists; same account and persona; same verse type, channel key, room and channel; latest admission `failed`; not removed or quarantined; no other operation replaced it (RMS11). A replacement or fingerprint without an operation is RMS12;
  - AFTER INSERT `record_verse_chat_operation`: the receipt. A second insert of the same operation fails 23505 on `verse_chat_operation_receipts_pkey`, so the API replays;
  - `cancel_verse_chat_operation_v1(user, op, reason)` under the same lock: committed (with the message id) or a tombstone; service_role EXECUTE only.
  - **SENSITIVE** (triggers on an existing table on the room write path; new per-user tables). Pre-approved (A3). An insert that sets none of the columns behaves as today.
- **Rollback:** lock-first (it locks the three tables before its guard). It refuses while any receipt, tombstone or message operation value exists (keep them and roll back the API only: an older API never sets the columns). Otherwise it removes everything 22 added. A re-run refuses.
- **Proof** `tests/verseChatOperations.pgproof.mjs` (disposable `postgres:17`, minimal live shape, writes as service_role; in CI) passes **23/23**:
  - apply (grants, RLS, columns, triggers, EXECUTE); a legacy send is unchanged; a reliable send writes its receipt;
  - the same operation again → 23505, one message; the same operation from two connections at once → one message;
  - cancel before → tombstone and the send refused RMS10; cancel after → committed; a cancel waits for an in-flight insert → committed;
  - a replacement of my failed original commits; its exact replay → 23505; another operation → `replacement_exists`; two operations at once → one replacement;
  - **nine refusals with nothing written:** checking, released, awaiting review, removed, quarantined, another account, my other persona, another room, another channel. Also missing original, unkeyed, short fingerprint;
  - D-066 shape: service_role reads both tables and cannot write them directly (42501);
  - **control:** with the guard disabled and the unique key dropped, two replacements commit;
  - rollback refuses with receipts, and waits for an in-flight reliable send, then refuses; rollback when empty removes everything; legacy sends still work; a second rollback refuses; forward again; a second forward refuses.
- **Deletion manifest:** both tables are PURGE by `user_id` (`roraArch/contracts/accountDeletion.js`). Its legal binding is refreshed (the only binding change on this branch): `2aed2c0b…` → **`6da56339…3f2e`**. The manifest unit test passes 46/46. **At the grant, the live `accountDeletionManifest` proof must run AFTER 22**, because it names the two new tables (as with 15 and 16 in release 2).

### 4.1 The API (chunk 3)

- **`verseArch/chat/roomOperation.js`** (new):
  - `requestRoomOperation`: the `Idempotency-Key` UUID; the keyed verifier fingerprint over the validated body and each file's name, type, size and SHA-256; `replacesMessageId` only with a key (else 400 `replacement_requires_operation`);
  - receipt read (409 `idempotency_conflict` on a different request; 410 `operation_expired` after 30 days);
  - tombstone read; `cancel_verse_chat_operation_v1`;
  - the SQLSTATE mapping (RMS10/11/12 → codes; 23505 on the receipt key = replay; on the replaces key = `replacement_exists`).
- **`verseService.sendChatMessage`:**
  - the operation is parsed right after the coordinate checks;
  - **receipt-first replay** after the complete authority boundary and BEFORE any upload or write: the same message in the owner's view (current admission), `routing.source` `operation_receipt`, `operation.replayed` true;
  - the writers get `operationColumns` (empty for an unkeyed send, which writes exactly today's columns);
  - the catch maps the database's answers; a concurrent first send of the same operation (23505 on the receipt key) is answered as a replay.
- **New handlers:** `getRoomOperationStatus` (committed with the owner message / 410 / cancelled 404 / held 202 or decided 200 with the held-text item / `operation_not_found` 404 / 503) and `cancelRoomOperationRequest` (the database fence; a held copy is withdrawn as well).
- **Routes** (`verseController.js`): `GET /verses/chat/operations/:operationId` and `POST /verses/chat/operations/:operationId/cancel` (`requireAuth`, rate limit `vchat-op` 120 a minute). The `/chat/send` text gate gets `existingOperation: verseChatOperationReceipt()`, so a committed keyed send resolves its receipt before any screening (011-B). The held namespace stays today's `route:verse_chat POST /chat/send`.
- **Schema:** `verseChatSendSchema.replacesMessageId` (uuid, optional).
- **Retention:** `cleanupReliableActionReceipts` prunes both new tables after 30 days. It skips a database without 22 (42P01/PGRST205) and adds `roomExpired` only when non-zero.
- **Not changed, on purpose:** migration 11's held-text fences (`held_text_receipt_fence_v1`/`held_text_decision_fence_v1`). A keyed room send's held row keeps today's route namespace, where the held row's own transitions decide; the cancel's tombstone refuses a later release write (RMS10).
- **Tests:**
  - `tests/cs6RoomRetry.test.mjs` **9/9**, through the real `verseService` handlers over in-memory tables. The contract's **30 examples** are what the handlers answer (`UPDATE_CONTRACT_FIXTURES=1` regenerates them). It covers: unkeyed unchanged; keyed columns; replay with no write; fingerprint (body and file bytes); every refusal mapping; the gate probe and route wiring; the held cancel withdraws the held row; retention prune and skip.
  - `textScreeningGate.test.mjs` inventory: `/chat/send` now pins its probe `verse_chat_operation_receipts`.
- **Bindings refreshed** (bound files changed): `verseService.js` `4e386b14` → `2a7abbe5`, `verseModel.js` `c7faee38` → `08f3e842`, `verseController.js` `f9f2c004` → `c45b78e5`, `mobileRetentionService.js` `32ef596f` → `ad2e4b18`. 349/349, `activationAllowed=false`.
- **Environmental (identical on the base, in place):** `mobileRetention.proof` (needs the disposable harness), `messagesReadPrivacy`, `mainAcceptanceContent` and `publicationGateEdits` pgproofs (need `RORA_PROOF_STATE`). The other node:test files that import the changed modules pass: `chatAttachmentLimits` 31/31, `designStudioDefaultBindingPolicy` 7/7.

### 4.2 CS6-PRESEND-1 (chunk 4): contract shape

- **What exists** (source, cited and pinned by `tests/cs6PresendContract.test.mjs`, **8/8**):
  - **Main DM and Look Into already stage per send operation and slot BEFORE Send.**
    - Main: `POST /rora/main/messages/threads/:threadId/uploads/:operationId/:slot`, its `/status`, then `send-staged` with `stagedAttachments [{slot, source}]`.
    - Look Into: the same, with `uploadId` = the send operation id.
    - The stage key binds the account, thread, operation and slot. The server recomputes the SHA-256. The same slot with other bytes is `media_upload_key_conflict`; uploading into a committed or cancelled operation is refused.
  - **Channel Hub** (`/:id/channel-hub/attachments/stage`) and **Showcase works** (`/:id/showcase/media`) already stage on selection.
  - **L1 runs at stage time** (`admitKnownContent` in `shared/stagedMediaUpload.js` and the Hub `attachmentService.js`).
  - A stage lives 24 h; cleaned records are purged after 30 days.
  - **L2 answers are already kept per owner by content** (`media_screening_results`, keyed by sha256, capability, provider, model, rendition and owner; 30-day reuse).
- **So the client half (part A) needs no new server API:** create the operation id at first attachment, stage each file when picked, and fix the text and slot list at Send. Removal = leave the slot out; reorder = list order; replace = a new slot. The contract also covers recovery (lost replies, restarts, the account/thread boundary, expiry, bare 404 = unknown), refusals (CS-1 at stage; L1 generic; L2 and exhausted after Send per cs6-send .3) and disposal (24 h expiry; no discard route for DM stages).
- **The server half (part B, next chunk):** when a stage on those four surfaces is stored and L1-cleared, queue one L2 prescreen for its owner. The worker screens it as it would screen the sent subject and stores only the provider answer; it decides nothing. After Send, the subject's screening finds that answer and decides at once. A failed or unfinished prescreen changes nothing (fail-closed as today). It is invisible to clients.
- **Not pre-staged in 2.2: native Verse rooms and posts** (both multipart at Send). A pre-send stage there would be a new write path. Both checks are still reused by content on a re-send or retry (cs6-room-retry). This is recorded as the remaining gap of CS-6 item 1.

### 4.3 CS6-PRESEND-1 part B (chunk 5): the L2 prescreen of a stored stage

- **Contract `cs6-presend-2026-11-01.2`.** The shape is unchanged from `.1`; `partB_prescreen.state` is now BUILT, with its surfaces, queue and limits. Clients do nothing: no new field, route, status or label. `cs6PresendContract.test` (**9/9**) pins the version, both enqueue call sites, the migration's surface CHECK and owner+sha key, and the Showcase admission path.
- **Surfaces, corrected from `.1`:**
  - The prescreen surfaces are **Main DM / Look Into message stages** (`message_stage`) and **Channel Hub stages** (`channel_hub`).
  - **Showcase is not a prescreen surface.** A Work image is stored as a held `verse_resource` (`createProfileImageResource` → `buildResourceRow` sets `moderation_status` held → `admitCreatedResource` → `admitResourceMedia`). Its own L2 admission is therefore queued at selection already. A prescreen would only screen the same bytes twice. Migration 23 refuses `showcase_work`.
- **Migration 23 `PLATFORM_SWEEP_2026-11-01_23_media_prescreen.sql`** (sha256 `50ac3c4291e5307df8073a35b72a17dcaca1d04b36d58edbd6145e1d1a03ec34`). It is pre-approved and additive: a new table and three new functions, with nothing existing changed. Not applied; it goes in the 2.2 grant.
  - `media_prescreen_jobs`: one row per (owner, sha256), keyed by `media_prescreen_jobs_owner_sha_key`. It holds the object's location, MIME type, class, surface, stage expiry and status, never content. Claim and finish shapes are CHECKed. RLS is on; PUBLIC/anon/authenticated are revoked; service_role has SELECT and DELETE only (writes go through the functions).
  - `enqueue_media_prescreen_v1` (service_role) answers `queued`, `duplicate` (same owner and bytes) or `skipped` (stage already expired). Invalid input is `22023 media_prescreen_invalid`.
  - `claim_media_prescreen_v1` (rora_media_worker, service_role) first marks expired stages `skipped stage_expired`. It re-queues a claim older than 10 min (after 3 attempts the job fails as `claim_abandoned`), prunes finished rows after 7 days, then claims queued rows of the asked classes with SKIP LOCKED (1..20 per call). The payload is the location, class, owner and attempt.
  - `finish_media_prescreen_v1`: only the claiming worker can record `done`, `failed` or `skipped`; anyone else gets `stale`.
  - **Deletion manifest:** `media_prescreen_jobs.owner_user_id` is PURGE (`accountDeletion.js`, binding refreshed).
- **Rollback `…_23_media_prescreen.rollback.sql`** (sha256 `5237e52df4cea25f5b1cac4f9ebb6b34c0202b64cfacfd881f54a6a297a6a206`), data-preserving:
  - It runs READ COMMITTED, locks the table ACCESS EXCLUSIVE before the guard (the PS-SEC-DB-721/063 rule) and refuses while a job is queued or claimed.
  - Finished rows are job bookkeeping only. The provider answers they produced stay in `media_screening_results`.
- **API** (`mediaArch/prescreen/enqueuePrescreen.js`, new). It never throws and never fails an upload.
  - Answers: `queued` (wakes the worker through the existing `requestMediaWorkerDispatch`), `duplicate`, `skipped`, `not_applicable` (class or surface not prescreened, or invalid input), `unavailable` (the function is missing, PGRST202/42883) or `error`. Codes only are logged.
  - **Wiring:**
    - `shared/stagedMediaUpload.js` `stageMessageAttachmentUpload` enqueues after `stageUpload`. That is after L1 cleared and the stage was stored; L1 throws otherwise. It uses the stored digest and the stage's `expires_at`, which `stageUpload` now also returns as `expiresAt` (additive).
    - The Hub's `attachmentService.js` enqueues after `markVerified` and the parts scan, with the stored inspection's sha256 (injectable `enqueuePrescreen`).
  - **Order-independent deploy:** an API without migration 23 gets `unavailable`, and a worker without it finds `prescreen_available()` false.
- **Worker** (`embed-worker/rora_embed_worker.py`; binding refreshed `8fe285f5` → `b92851d8`):
  - `claim_media_jobs` asks for prescreens only when admission and legacy returned nothing (the lowest lane, the same per-lane classes).
  - `run_media_job` routes `via == "prescreen"` to `run_prescreen_job`. That calls `assess_object` with the active policy and the per-owner `screening_store_for`, so the provider answer lands in `media_screening_results` exactly as for the subject.
  - Results: all completed gives `done completed`; any pending gives `done provider_pending`; anything else gives `failed incomplete`. No policy or no store gives `skipped`.
  - An exception gives `failed worker_error` and never reaches the moderation-job failure path. No decision writer is called.
- **Privacy text consistency (checked, no change):**
  - The current policy says every image and video *uploaded* to Rora, including in direct messages, is checked for nudity. A staged attachment is an upload.
  - The policy also says Google never receives a file before the known-content check. Both enqueue points come after L1 cleared, and the worker sends the same reduced copy.
- **Evidence:**
  - `mediaPrescreen.pgproof` **10/10**, in CI (Security Node Suites): `evidence/release-2-2/media-prescreen-pgproof.txt`. It covers grants, dedupe, no direct DML, the claim payload, two workers with SKIP LOCKED where all six are claimed exactly once, finish ownership, expiry, stale reclaim and prune, a negative control without the key, the rollback refusal including an in-flight enqueue race, and the rollback/forward cycle.
  - `embed-worker/proofs/prescreen_contract.py` **9/9** (`evidence/release-2-2/prescreen-worker-proof.txt`). Every decision writer is a forbidden stub. It covers the completed, pending, failed, no-policy, no-store and exception cases, claim priority and lanes, and the **real `VisionSafeSearchAdapter` reusing a prescreened answer from the per-owner store with 0 provider calls**; another owner gets no reuse. Benign fixtures only; no image is sent anywhere.
  - Existing worker proofs unchanged: `scan_parts_contract` 24/24, `scan_failed_contract` 8/8.
  - `cs6Prescreen.test` **7/7**: the real `stageMessageAttachmentUpload` with in-memory storage and a fake L1 stage. The enqueue arguments equal the stored digest and expiry; a mocked L1 match queues nothing; a failing or missing queue never fails the upload; plus the enqueue units and the Hub wiring pin.
- **Limits:**
  - The worker Python proofs are not run by any CI workflow (as before); they are run here.
  - **D-066 runtime read:** the pgproof proves the grant shape. The read through the backend's runtime identity is a grant step after migration 23 is applied (listed in the 2.2 proposal).
  - **Deploy units:** 2.2 now includes the embed worker and migration 23.

## 5. Checks on this branch (so far)

- whole backend vitest **3712/3712**, 258 files (3704 + the 8 new);
- `ciGate.test` 11/11; `check:syntax` 0;
- node:test `channelHubReliableSendHandler.contract` 1/1, `commandPanelOperationalTelemetry` 17/17, `lookIntoCommunicationContract` ok;
- legal: `assertLegalArtifactIntegrity({verifySources: true})` `{"bound":349,"activationAllowed":false}`. One binding refreshed in chunk 2: `accountDeletion.js` (the manifest entries for migration 22).
- chunk 2: whole vitest still **3712/3712**; `verseChatOperations` 23/23.
- chunk 3: whole vitest **3721/3721**, 259 files (+9 room retry); `check:syntax` 0; 349/349 after the four binding refreshes.
- chunk 5 (part B): whole vitest **3737/3737**, 261 files (+7 prescreen, +1 presend pin); `check:syntax` 0; `ciGate.test` 11/11; `stagedMediaUpload` 4/4 and `msgMediaSafetyUnits` 23/23 (node:test); 349/349 with `activationAllowed=false` after four refreshes (`accountDeletion.js` `6da56339` → `24f47473`, `stagedMediaUpload.js` `3b726800` → `43ab45a9`, `attachmentService.js` `578a78c4` → `27afdf0e`, `rora_embed_worker.py` `8fe285f5` → `b92851d8`); `checkLegalRelease` shows only the 4 inherited issues; secret scan passed.

## 6. Next on this branch (order)

1. ~~**CS6-ROOM-RETRY, API chunk**~~ **done (§4.1).** Was: wire `Idempotency-Key` and `replacesMessageId` into `sendChatMessage` (replay, error mapping); add the status and cancel routes; map held-text durability (scope `route:verse_chat POST /chat/send` → `verse_chat_operation_receipts`); add the retention prune for both tables; generate the response examples (`.2`). Originally: a native-room idempotent replacement send with exact status and a canonical receipt, covering predefined (verseType/channelKey) and self-Verse (verseId/room/channel) routing. It keeps one durable replacement per failed original, with its text/reply/file identity re-checked, and the replacement receipt is durable before the original is deleted. It needs a durable operation record: reuse `client_operation_receipts` if it fits, otherwise a pre-approved migration with its proof.
2. ~~**CS6-PRESEND-1 part B**~~ **done (§4.3).** Was: the L2 prescreen lane: a queue (migration 23), the enqueue at the four stage-stored points, a worker lane that screens into `media_screening_results` only, and the proof that the subject's screening reuses it. Part A and the contract are done (§4.2). Originally: pre-content attachment start, status and disposal, and the commit reference on every listed surface. It reuses the existing stages (Main/native DM staging, Hub selection staging) where possible.
3. **CS-6 item 5 (next):** the rolling re-scan. It builds the re-check job (visible media first; deleted and held media excluded; low rate; re-check on view without delay; normal L1 handling; invisible to users) with the **first full pass OFF**.
   - **The coordinator's question "can one approval cover both?": yes.** The first full pass of the rolling re-check scans every stored image once, which is what PS-U.05's backfill would do. One grant line can approve "the first full pass of the rolling re-check (which also performs the PS-U.05 backfill)".
   - The owner's 30 Oct no-backfill decision then needs the owner's word to be lifted, in that grant.
4. **036 and LEGAL-SLIP-1:** the off-site copy (data-host grant steps), the corrected current-policy paragraph (an interim notice), and the lightest correction of the upcoming v2 text. Anything that would move 2 December or need a user email is flagged for the owner, not done.
5. One server-source: the whole delta on `server/platform-sweep-22-r` with full CI, the cumulative android binding request folded, and the iMac's delta review from R2.1.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-source.md
