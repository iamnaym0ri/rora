# Release 2.2 server source: the final readiness round (server-source, §7)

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
| 2 | CS-6 item 5, the rolling re-scan (first full pass OFF until the owner approves it in the 2.2 grant) | **built, OFF**: contract **`cs6-recheck-2026-11-01.1`**, migration 24, the essential job and re-check on view (§4.4). The grant switch is named there |
| 3 | PS-OPS-INFRA-036: the off-site copy to R2 `offsite-backups` as data-host grant steps, plus the website-only backup wording (LEGAL-SLIP-1) | **done on source** (§4.6 grant steps; §4.7 the notice `backups-interim` for the current policy and v2) |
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

### 4.4 CS-6 item 5 (chunk 6): the rolling re-check of stored media, shipped OFF

- **Contract `cs6-recheck-2026-11-01.1`** (`contracts/cs6-recheck-contract.json`); `cs6Recheck.test` (**14/14**) pins the switch, its defaults, the priority tables and the exclusions to the code. Clients do nothing.
- **THE SWITCH (the grant line):** run as the database owner in the owner's grant session (no API role can execute it):
  - **On:** `SELECT public.set_media_recheck_mode_v1('on', '<grant reference: first full pass approved, covers PS-U.05>');`
  - **Off, at any time:** `SELECT public.set_media_recheck_mode_v1('off', '<reason>');`
  - It takes effect at the next scheduler tick, within a minute. No variable and no deploy are involved. Every change is logged (`media_recheck_mode_log`: mode, note, database user).
  - Switching on starts **cycle 1 = the first full pass**. Every stored object in the API's media buckets is re-checked once, most visible and newest first. **That is the PS-U.05 backfill, so the same grant line lifts the owner's 30 Oct no-backfill decision.**
  - **Rate:** the optional 3rd/4th arguments set the batch per tick (1..20, **default 4 a minute, PROPOSED**) and the minimum time between cycle starts (at least 1 day, **default 7 days, PROPOSED**). There is no published Arachnid limit (O-11), and a 429 is retried with backoff.
- **OWNER DECISION at the grant: when to switch on.**
  - The v2 policy (effective 2 Dec) already says "Stored images and videos may be re-checked later against updated lists".
  - The served policy until then (v1 plus the `safety-checks-interim` notice) describes checks at upload only.
  - So either switch on after v2 is in force, or accept the interim notice for an earlier start. No text change is proposed and no email is needed.
- **Migration 24 `PLATFORM_SWEEP_2026-11-01_24_media_recheck.sql`** (sha256 `4be16a75ef41361322eb9bee104781be945c516e74e625dd8128f22ac98b3e85` (chunk 8, with the object fence; was `25c97029…` at chunk 6); pre-approved; additive, new objects only; sensitive in effect once ON because it can suspend accounts). Not applied.
  - **Tables:** `media_recheck_control` (one row: mode default `off`, cycle, batch, interval), `media_recheck_mode_log` (append-only) and `media_recheck_items` (one row per stored object: location, last cycle checked, outcome, retry state, last opened; never content or a digest). RLS is on; nothing is granted on the tables to anon, authenticated or service_role.
  - **`media_recheck_tick_v1` (service_role):** OFF returns `{mode:'off'}` and does nothing. ON, it:
    - starts or advances the cycle;
    - inventories new objects (500 a tick, the API's buckets only, never `child-safety-evidence`) and forgets deleted ones;
    - claims a batch with SKIP LOCKED under the control-row lock. Order: opened since the last check; then media others can see (`user_profiles`, `verse_sub_accounts`, `rora_posts`, `verses`, `verse_boards`, `verse_resources`); then messages from the last 30 days; then other referenced objects; then unreferenced objects; newest first in each;
    - **excludes** deleted media (a non-live removal fence, a deleted object record, all references inactive) and media under a legal hold (`child_safety_preserved_media` in force). An object that matched is never claimed again.
    - The owner it hands out is the object record's owner, else the single active reference owner, else none (never a guess).
  - `finish_media_recheck_v1`: only the claiming worker records an outcome; `held` backs off (5 minutes, doubling, at most 24 h).
  - `request_media_recheck_v1`: re-check on view. `media_recheck_status_v1`: mode, cycle and progress, never outcomes.
- **Rollback `…_24_media_recheck.rollback.sql`** (sha256 `7593a78de242e28fc3191b9cc132cc81d8fb7156d5c64c71f8dda87b97e1c144` (chunk 8; was `5e1a38f3…`)):
  - lock-first (all three tables ACCESS EXCLUSIVE before the guard; READ COMMITTED);
  - it refuses while ON, while a claim is in flight, and once the switch has ever been used. After first use the off path is the switch, which keeps the approval log.
- **API:**
  - The L1 stage gains `recheck` (`admit` with `reuse: false`). Every matcher is asked and no clearance is reused; prior matches and the fence still apply. A match runs the normal match handling: seal, case, suspension (the ban layer then hides the account's content and the byte authority refuses its media), session revocation, report and owner alert. It answers `clear` / `match` / `refused` / `held` instead of throwing. Uploads are unchanged: clearance reuse is pinned both ways.
  - `mediaArch/recheck/mediaRecheck.js` is the essential job `essential.media_recheck`, run once a minute under its lease. It reads each claimed object's bytes, takes the type from storage metadata or else the extension, re-checks, then records the outcome. A `held` answer ends the batch. No counts out.
  - `mediaArch/recheck/viewNote.js` holds re-check on view. The byte streamer (`storageObjectStream.js`, the one browser byte path) notes each served object in the background. It notes only while the same process's tick saw ON within 5 minutes, once per object per 10 minutes. **With the switch OFF it makes no call at all.**
  - The operator alert hint is `essential.media_recheck`.
- **Evidence:**
  - `mediaRecheck.pgproof` **13/13** (`evidence/release-2-2/media-recheck-pgproof.txt`), in CI. It covers grants and the D-066 shape; OFF does nothing; the switch is owner-only and logged; the inventory takes media buckets only; priority order; exclusions (fence, deleted record, inactive refs, hold in force vs lapsed); owner resolution; finish ownership, backoff and matches never again; cycle completion, rest and cycle 2; on view; deleted objects forgotten; two replicas never claiming the same object; rollback refusals; and the rollback race with a negative control (without the lock the owner's log row is lost).
  - `cs6Recheck.test` **14/14**: the real stage with a mocked match (no real or simulated imagery; benign generated squares), the runner over an in-memory database and storage, the view-note gating, and the contract pins.
  - `mainBatch4ShareAvatars` caught an early version of the view note that called the database while OFF; the version above makes none.
- **Limits (UNRESOLVED for the coordinator, none blocks):**
  - A match on an object with **no single owner** (shared or seed media) opens the case and alerts the owner but suspends nobody, so the object stays served until the operator removes it. An automatic object fence would change the byte authority (sensitive live patch); it is not built.
  - Ranking uses reference lookups per due object: fine for hundreds of objects, but a stored tier index is needed at a much larger scale.
  - Images are re-checked as stored (Rora's re-encoded copy), not as originally uploaded.

### 4.5 Embed-worker proofs in CI (coordinator add-on after #1626)

- **New job "Embed Worker Proofs"** in Rora Backend Suites: Python 3.12, no package install, no network, no secret. It runs `embed-worker/proofs/run_worker_proofs.py --ci`. `infra/release/ciGate.mjs` now requires it (ciGate 11/11).
- **The `--ci` list:** `media_policy_contract`, `content_tier_contract`, `database_url_contract`, `scan_parts_contract`, `scan_failed_contract`, `prescreen_contract`, **6/6**. Each also passes with site-packages disabled (`python3 -S -I`), as on a bare runner (`evidence/release-2-2/worker-proofs-ci.txt`).
- **Kept local, and why** (no provider credential needed for any of them):
  - `google_credentials_contract`, `vision_rendition_contract`, `video_adapter_contract`, `specialist_and_result_contract`, `safety_providers_contract`, `safety_unanswered_contract`, `publication_pipeline_contract` and `verify_tool_contract` need the worker's packages (fastapi, pillow, google-auth, requests, httpx). `check_go` refuses a package install in this relay task, so they cannot be proved here before being made required.
  - The Docker ones (`media_dispatch_pg`, `video_e2e_pg`, `integration_real_migrations_pg`) need the rehearsal database.
  - Adding the package-backed list to the job is a one-line follow-up once a session that may install them proves it.

### 4.6 PS-OPS-INFRA-036 (chunk 7): the off-site copy, as data-host grant steps

The code is on source since round 2 (round2 §41.3; `infra/vps/recovery-backup.py` `offhost`, the runbook, `test_recovery_retention.py` 17/17); nothing in it changes here. Release 2.2 runs it. These steps go into the 2.2 proposal **in this order**; secret values are never typed on a command line, printed or written to a receipt (by name only: `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY`).

1. **Cloudflare (owner)** (coordinator 2.2 backups decision; the owner confirms at the grant):
   - The bucket `offsite-backups` exists.
   - **Lifecycle rule: delete objects 7 days after upload.** This matches v2's "about seven days" and the notice (§4.7), so the only new fact is where an encrypted copy is kept.
   - **An R2 API token scoped to that one bucket only** (these are the grant inputs `ACCESS_KEY_ID` / `SECRET_ACCESS_KEY`; the owner confirms the scope).
   - **A bucket lock rule (R2 bucket settings) retaining objects for 7 days, if the account offers it**, so the data host's credential cannot delete or overwrite a copy first. Availability is **UNKNOWN (owner supplies)**. Without it, a compromised data host could delete the off-site copies; record that as the owner's decision.
2. **Web first:** deploy the web build of R2.2, which carries the `backups-interim` notice, **before the first off-site copy**. Passive check: `/privacy` on rorasocial.com shows the section `backups-interim`, whose text hashes to `4d97ea259db0726831fdd96ddece48db0707c50a2e4d60a6996dd02d4d4d80f7` (the check used for `254dba5b`). The web rollback target is the production deployment active at P0.
3. **The data host (the OVH VPS), as root:**
   1. Install rclone from the distribution and record `rclone version` in the receipt.
   2. Create `/etc/rora-recovery/rclone.conf` with mode 600, owned by root, and fill it from the owner's secure input (never echoed):

          [offhost]
          type = s3
          provider = Cloudflare
          access_key_id = <ACCESS_KEY_ID>
          secret_access_key = <SECRET_ACCESS_KEY>
          endpoint = https://<account-id>.r2.cloudflarestorage.com
          no_check_bucket = true

   3. Add to `/etc/rora-recovery/config.json`: `"offhost": {"rcloneRemote": "offhost:offsite-backups", "rcloneConfig": "/etc/rora-recovery/rclone.conf", "verify": "download"}`. Use `"verify": "list"` with a list-only credential.
   4. Run `sudo infra/vps/install-recovery.sh` from the reviewed R2.2 checkout.
   5. Run `sudo systemctl start rora-recovery.service`. Then `jq '.offhost.state, .offhost.verified, .review' /var/lib/rora-recovery/status.json` must show `"copied"`, `"download"` and no review.
   6. **Before the migrations,** record the newest point's name and time as this release's restore point.
4. **rora-Server:** once step 3.2 is done, remove `ACCESS_KEY_ID` and `SECRET_ACCESS_KEY` from the backend-logic `.env` (the 048 direction in the owner's 31 Oct note).
5. **The restore proof** on rora-Server (another host), per runbook §4, with the owner's key from the password manager (the key never goes to the VPS).
   - Credential: a read-only R2 token if the owner has one; otherwise a temporary rclone config with the same token, deleted after the proof.
   - The receipt records the measured RTO and the recorded RPO.
   - `keyRecoveryTested: true` only after the proof passes.
6. **Rollback** (the copy is additive):
   - Remove `offhost` from `config.json` and rerun `install-recovery.sh`; the job keeps its local-only status shape.
   - Off-site objects expire through the lifecycle rule.
   - If the copy is rolled back, also roll the web back to the P0 deployment, so the notice does not describe a copy that no longer runs.

### 4.7 LEGAL-SLIP-1 (chunk 7): the website-only backup wording

- **The slip:**
  - The v2 Privacy Policy (noticed, effective 2 Dec) p10 says the recovery copies are kept for about seven days, on the same server as the database, and "would not survive the loss of that server". Its p8 says OVH holds them. The off-site copy (§4.6) makes those sentences untrue from the day it runs.
  - The served `2026-09-05` policy says nothing about backups.
- **The wording: one interim notice, `backups-interim`** (`shared/legal/catalog.json`, "Recovery copies kept away from our database server", sha256 `4d97ea259db0726831fdd96ddece48db0707c50a2e4d60a6996dd02d4d4d80f7`; chunk 9, after the coordinator's 7-day decision; chunk 7 had 30 days, `9328cc8a…`). It says:
  - the daily encrypted copies of the database, stored files and service configuration are also kept in Cloudflare R2, away from the database server;
  - Cloudflare cannot read them: each copy is encrypted before it leaves the server, to a key neither that server nor Cloudflare holds;
  - **the copies at Cloudflare are deleted about seven days after they are made, like the copies on the server**, so removed information can remain in an encrypted copy for up to about seven days;
  - a restored copy is checked against deletion and restriction records;
  - **it corrects the 2 December policy only where it says the copies are stored only on the database server and that OVH holds them: an encrypted copy is also kept at Cloudflare for about seven days.** A later version of the policy will include it.
- **The current-policy interim paragraph and the v2 correction path are the same notice.** Its `appliesTo` lists the current policy AND the 2 December policy, so `CurrentPolicy.jsx` shows it now and keeps showing it after 2 December. The two earlier notices list only the current policy and retire then.
  - The v2 text, its id and hash, the owner's review (`reviewedFinalDocuments`) and the 2 December date are untouched.
  - No acceptance and no email. `catalog.json` is not a bound file: 349/349 unchanged.
- **Checks:** `legalInterimNotices.test` **5/5**. It pins:
  - every notice's id, kind, listed documents, acceptance `none` and hash, with a changed paragraph failing;
  - that the earlier notices retire on 2 December;
  - that the v2 sentences it corrects are still the noticed text;
  - each fact against `recovery-backup.py`, its example config (`keepDaily` 7) and the runbook (public certificate only; the VPS never deletes off-host objects).
  - The client test `CurrentPolicy.test.mjs` uses its own fixture notices and is unaffected.
- **Owner or coordinator decisions (UNRESOLVED, not blocking):**
  1. **Is a website notice enough?** With 7 days, the retention promise is unchanged and only the place changes, which is the coordinator's reason for a website-only notice. The owner confirms at the grant. The precedent: the owner made the 31 Oct interim notices website-only. An in-app notice is android's mechanism; any email needs the owner's approval of that specific email.
  2. **`/legal/upcoming` shows v2 without the notice until 2 December** (the upcoming reader does not render interim notices). Optional finding for android: render the notices listed for the upcoming document there too.
  3. **The R2 lifecycle is 7 days** (coordinator decision), matching v2 and the notice (§4.6 step 1); the runbook says the same.

### 4.8 PS-FUNC-IOS-722 (priority, read-only)

- **Outcome (informational #1632 to the iMac):** the cancelled iPhone post never reached the API, and nothing was written.
  - Only its CORS preflight did: `OPTIONS /verses/aesthetic/posts/create` at 01:14:16.898Z, 204 in 24 ms.
  - No POST to the route reached Railway's edge in 00:50–02:10Z.
  - Audit-role counts from 01:13Z: 0 stages, 0 admissions, 0 media jobs (positive control passed).
  - The persona's post list answered 304 afterwards.
- **No server cause and no server fix.** The time went between the phone and Railway, after the preflight.
  - The Cloudflare edge view is UNKNOWN: the O-7 token has no analytics permission.
  - For android, as a finding: a 12 s total timeout is short for a mobile multipart upload through a proxy that buffers bodies.
  - Evidence: `evidence/ios722/` (commit `1a7ff143`).

### 4.9 THE L1 OBJECT FENCE (chunk 8; coordinator decision on #1630): a sensitive byte-authority change

**For the iMac review, named as such.** A stored object that a known-content re-check matched is **withheld at once, on every byte path, whoever owns it**. This includes the case with no single owner, where no suspension hides it. The fence is withhold-only (no byte is deleted; the sealed evidence is the preserved copy), fail-closed, logged, and reversible only by the operator after review. The case and the owner alert are unchanged. Contract **`cs6-recheck-2026-11-01.2`** (`objectFence`).

- **Database** (migration 24, extended; not applied anywhere, so no new migration is needed):
  - `media_object_withholds` holds location, the matched bytes' sha256 and `withheld_at`; on release, `released_at`, `released_by` (database user) and `release_note`. RLS is on and no API role has a grant.
  - `finish_media_recheck_v1(..., 'match', sha256)` writes the withhold **in the same transaction as the outcome** and enqueues the existing durable CDN invalidation (`enqueue_media_invalidation_v1`, now a prerequisite). A later match withholds a released object again.
  - `media_object_withholds_v1()` (service_role) returns the active list only.
  - `release_media_withhold_v1(bucket, key, note)` can be executed by no API role (the database owner, after review). The row keeps the release record.
  - The rollback also refuses once any object has been withheld.
- **API** (`mediaArch/withheldObjects.js`): each process keeps the active list in memory.
  - It refreshes at most every 15 s; the process that records a withhold applies it at once.
  - A failed refresh keeps the last good list for at most 60 s, then **every byte path answers unavailable instead of the bytes**. A truncated list is never trusted. Without migration 24 (the function is missing) nothing is withheld, so the deploy order does not matter.
- **The byte paths** (a test proves these are all of them: `createSignedUrl` exists only in the two signing modules, and every browser stream goes through the streamer):
  1. **`storageObjectStream.js`**, the one browser byte streamer: public media, owned media, Verse resources, Showcase, Channel Hub, content delivery and the operator review screens, so nobody at Rora views the material. A withheld object is `NOT_FOUND`, exactly like a missing object, and nothing is fetched; when the fence cannot answer the result is `UPSTREAM_UNAVAILABLE`. It is not a permission check: it is about the object, whoever asks.
  2. **`shared/resourceStorage.js` `createResourceSignedUrl`:** no link is minted (`MEDIA_WITHHELD`; the resource access answers 404 `FILE_UNAVAILABLE`).
  3. **Channel Hub `access()`:** `CHANNEL_HUB_ATTACHMENT_NOT_FOUND` 404 and nothing is signed; when the fence cannot answer, a retryable 503.
  4. **CDN:** the enqueued invalidation, which the runner dispatches at once.
- **The runner:** on a match it passes the re-checked bytes' sha256, withholds locally first, and dispatches the purge. An outcome it cannot record fails the job, which the scheduler retries and then alerts the operator about.
- **Test seam:** the vitest setup (`tests/helpers/vitestSetup.mjs`, `vitest.config.mjs` `setupFiles`) pins an empty set for suites without a database. The seam refuses in production, and a test proves no backend source outside tests/ calls it.
- **Evidence:**
  - `cs6ObjectFence.test` **12/12**, both ways on every path: withheld refused with nothing fetched, signed or minted; unmatched served or signed; unknown is fail-closed; the runner records the digest, withholds and purges.
  - **Negative controls:** with the fence line removed from the streamer, or from Hub `access()`, the matching test fails.
  - `mediaRecheck.pgproof` **14/14** (`evidence/release-2-2/media-recheck-pgproof.txt`). The new step covers: the match withholds with its digest and enqueues one invalidation; the API reads only the active list and cannot read the table or release; the owner releases with a note and the record stays; a later match re-withholds; a bad digest is refused. The rollback now refuses on a withhold record.
  - `cs6Recheck.test` 14/14 (version `.2`).
- **Limits:**
  - Another API process applies a new withhold within its 15 s refresh.
  - A signed link minted before the withhold stays valid until it expires (short-lived).
  - Other stored copies of the same bytes are withheld when their own re-check matches (prior match), not at the first match.

## 5. Checks on this branch (so far)

- whole backend vitest **3712/3712**, 258 files (3704 + the 8 new);
- `ciGate.test` 11/11; `check:syntax` 0;
- node:test `channelHubReliableSendHandler.contract` 1/1, `commandPanelOperationalTelemetry` 17/17, `lookIntoCommunicationContract` ok;
- legal: `assertLegalArtifactIntegrity({verifySources: true})` `{"bound":349,"activationAllowed":false}`. One binding refreshed in chunk 2: `accountDeletion.js` (the manifest entries for migration 22).
- chunk 2: whole vitest still **3712/3712**; `verseChatOperations` 23/23.
- chunk 3: whole vitest **3721/3721**, 259 files (+9 room retry); `check:syntax` 0; 349/349 after the four binding refreshes.
- chunk 5 (part B): whole vitest **3737/3737**, 261 files (+7 prescreen, +1 presend pin); `check:syntax` 0; `ciGate.test` 11/11; `stagedMediaUpload` 4/4 and `msgMediaSafetyUnits` 23/23 (node:test); 349/349 with `activationAllowed=false` after four refreshes (`accountDeletion.js` `6da56339` → `24f47473`, `stagedMediaUpload.js` `3b726800` → `43ab45a9`, `attachmentService.js` `578a78c4` → `27afdf0e`, `rora_embed_worker.py` `8fe285f5` → `b92851d8`); `checkLegalRelease` shows only the 4 inherited issues; secret scan passed.
- chunk 6 (item 5 + worker CI): whole vitest **3751/3751**, 262 files (+14 re-check); `check:syntax` 0; `ciGate.test` 11/11; node:test `msgMediaSafetyUnits` 23/23, `operatorMediaUpload` 1/1, `stagedMediaUpload` 4/4 (`mobileRetention.proof` environmental, as on the base); 349/349 with `activationAllowed=false` after two refreshes (`storageObjectStream.js` `891f4f0b` → `90675f92`, `accountLifecycleScheduler.js` `c6c4779b` → `c51d3f04`); `checkLegalRelease` shows only the 4 inherited issues; secret scan passed.
- chunk 7 (036 + LEGAL-SLIP-1): `legalInterimNotices` 5/5; whole vitest **3756/3756**, 263 files; 349/349 unchanged (`catalog.json` is not bound); secret scan passed.
- chunk 8 (object fence): whole vitest **3768/3768**, 264 files; `check:syntax` 0; ciGate 11/11; `mediaRecheck.pgproof` 14/14; 349/349 with `activationAllowed=false` after four refreshes (`storageObjectStream.js` `90675f92` → `f9cb1da8`, `resourceStorage.js` `c0d960b5` → `66687a99`, `attachmentService.js` `27afdf0e` → `c15f75e7`, `verseResourceService.js` `63c34cff` → `e6d5d70b`); secret scan passed.

## 6. Next on this branch (order)

1. ~~**CS6-ROOM-RETRY, API chunk**~~ **done (§4.1).** Was: wire `Idempotency-Key` and `replacesMessageId` into `sendChatMessage` (replay, error mapping); add the status and cancel routes; map held-text durability (scope `route:verse_chat POST /chat/send` → `verse_chat_operation_receipts`); add the retention prune for both tables; generate the response examples (`.2`). Originally: a native-room idempotent replacement send with exact status and a canonical receipt, covering predefined (verseType/channelKey) and self-Verse (verseId/room/channel) routing. It keeps one durable replacement per failed original, with its text/reply/file identity re-checked, and the replacement receipt is durable before the original is deleted. It needs a durable operation record: reuse `client_operation_receipts` if it fits, otherwise a pre-approved migration with its proof.
2. ~~**CS6-PRESEND-1 part B**~~ **done (§4.3).** Was: the L2 prescreen lane: a queue (migration 23), the enqueue at the four stage-stored points, a worker lane that screens into `media_screening_results` only, and the proof that the subject's screening reuses it. Part A and the contract are done (§4.2). Originally: pre-content attachment start, status and disposal, and the commit reference on every listed surface. It reuses the existing stages (Main/native DM staging, Hub selection staging) where possible.
3. ~~**CS-6 item 5**~~ **built, OFF (§4.4).** Was: the rolling re-scan. It builds the re-check job (visible media first; deleted and held media excluded; low rate; re-check on view without delay; normal L1 handling; invisible to users) with the **first full pass OFF**.
   - **The coordinator's question "can one approval cover both?": yes.** The first full pass of the rolling re-check scans every stored image once, which is what PS-U.05's backfill would do. One grant line can approve "the first full pass of the rolling re-check (which also performs the PS-U.05 backfill)".
   - The owner's 30 Oct no-backfill decision then needs the owner's word to be lifted, in that grant.
4. ~~**036 and LEGAL-SLIP-1**~~ **done on source (§4.6, §4.7).** Was: the off-site copy (data-host grant steps), the corrected current-policy paragraph (an interim notice), and the lightest correction of the upcoming v2 text. Anything that would move 2 December or need a user email is flagged for the owner, not done.
5. **One server-source (next):** the whole delta on `server/platform-sweep-22-r` with full CI, the cumulative android binding request folded, and the iMac's delta review from R2.1.

## 7. The release 2.2 server-source (chunk 9)

**Source:** the head of `server/platform-sweep-22`, pushed identically as **`server/platform-sweep-22-r`** for the full CI run. **Base:** R2.1 `78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd`. `server/platform-sweep-r` is untouched (the owner's 2.1 grant uses it).

### 7.1 What the delta holds (review it as one delta from R2.1)

| Chunk | Commit | Register | Section |
|---|---|---|---|
| 1 | `77b472ea` | FAST-REFRESH-PHASE6-PATH, CS6-HUB-RELEASE-RECEIPT (`cs6-hub-receipt-2026-11-01.1`), PS-SEC-DB-063 (lock-first rollbacks 01/04/06/11/12/13) | §1–§3 |
| 2–3 | `d19bd0b3`, `53bc0027` | CS6-ROOM-RETRY (`cs6-room-retry-2026-11-01.2`), **migration 22** | §4, §4.1 |
| 4–5 | `24343e5e`, `4febca0c` | CS6-PRESEND-1 (`cs6-presend-2026-11-01.2`), **migration 23** | §4.2, §4.3 |
| 6, 8 | `40ecb71b`, `833e000a` | CS-6 item 5, the rolling re-check, shipped OFF (`cs6-recheck-2026-11-01.2`) and **THE L1 OBJECT FENCE** (a sensitive byte-authority change), **migration 24**; the Embed Worker Proofs CI job | §4.4, §4.5, §4.9 |
| 7, 9 | `2cac9960`, this head | PS-OPS-INFRA-036 grant steps; LEGAL-SLIP-1 notice `backups-interim` (7 days, chunk 9) | §4.6, §4.7 |
| — | `1a7ff143` | PS-FUNC-IOS-722 read-only outcome (no server cause) | §4.8 |

**Migrations** (all pre-approved, additive, not applied; each with a lock-first data-preserving rollback and a CI pgproof; each needs the D-066 runtime read after apply):

| # | File | sha256 | Rollback sha256 | Sensitivity | Proof |
|---|---|---|---|---|---|
| 22 | `PLATFORM_SWEEP_2026-11-01_22_verse_chat_operations.sql` | `1cba01a15eb4b445d712d28e8724b85c8cc9a952053151f37779e76fd0be6aaf` | `82564c2291612bb78691add762c3c78d121dd7e7f3966037abc1e13bc5efe286` | SENSITIVE (triggers on `verse_chat_messages`, three nullable columns) | `verseChatOperations` 23/23 |
| 23 | `PLATFORM_SWEEP_2026-11-01_23_media_prescreen.sql` | `50ac3c4291e5307df8073a35b72a17dcaca1d04b36d58edbd6145e1d1a03ec34` | `5237e52df4cea25f5b1cac4f9ebb6b34c0202b64cfacfd881f54a6a297a6a206` | additive (new table and functions) | `mediaPrescreen` 10/10 |
| 24 | `PLATFORM_SWEEP_2026-11-01_24_media_recheck.sql` | `a9611a7201930df75fcbd05338c7b2fe6b697646a371cfa2a80bc1a94395532b` (§8; was `4be16a75`) | `cba9a671da77cb5aa71fce27025af674de9b82d994ae0bbfa8d7948ee88fe0b5` (§8) | additive in shape; SENSITIVE in effect once switched on (can suspend accounts; the object fence withholds bytes) | `mediaRecheck` 14/14 |

**Deploy units the delta needs:**
- the API;
- the embed worker (the prescreen lane);
- migrations 22, 23 and 24;
- the web, for the `backups-interim` notice (`shared/legal/catalog.json`), deployed before the first off-site copy;
- the data-host steps for 036 (§4.6).

There is no client code change (`rora-frontend`, `ios` and `android` are byte-identical to R2.1), no dependency change and no portal change. The phones pick the notice up with their next build.

**Owner decisions at the 2.2 grant:**
- the re-check switch line (§4.4), and when to flip it (after 2 December, or on the interim notice);
- the R2 lifecycle (7 days), a bucket-scoped token and a 7-day bucket lock if offered (§4.6);
- website-only adequacy of `backups-interim` (§4.7; coordinator: proportionate at 7 days).

### 7.2 Legal bindings and android's request

- **Folded:** android's cumulative `legal-binding-request.json` (`origin/android/platform-sweep`, last changed at `cfb9e32d`, unchanged at the head `36549a7a`). **15/15 entries are already current** in this tree (required = bound = on disk), so no entry changes. Its own instruction says "No further binding refresh requested".
- **For android:** its branch still carries the pre-v2 `rora-frontend/src/pages/legal/UpcomingPolicy.jsx` (`b051abe1`). R2.1 and this source carry the owner-granted v2 notice version (`711c38a0`, from the 31 Oct legal web release `6ecdd5d0`). Android's next sync should take R2.1's file. No request is needed: the binding already matches it.
- **Server refreshes in 2.2** (all verified): `verseService`, `verseModel`, `verseController`, `mobileRetentionService`, `accountDeletion`, `stagedMediaUpload`, `attachmentService`, `rora_embed_worker.py`, `storageObjectStream`, `accountLifecycleScheduler`, `resourceStorage`, `verseResourceService`. **349/349, `activationAllowed=false`**; `checkLegalRelease` shows only the 4 inherited issues. `catalog.json` is not bound.

### 7.3 Checks on this exact tree

- whole backend vitest **3768/3768**, 264 files; `check:syntax` 0; `ciGate.test` 11/11;
- **all 14 CI pgproofs** (the Security Node Suites list): childSafetyL1Evidence 28, heldTexts 20, accountDeletionReview 11, takedownRequests 16, leastPrivilegeGrants 10, auditReaderRole 19, parentLinks 19, parentControls 30, ageSignalSequences 11, migration21OauthIdentities 16, rollbackLockFirst 33, verseChatOperations 23, mediaPrescreen 10, mediaRecheck 14, every one passing;
- the Embed Worker Proofs job's list: `run_worker_proofs.py --ci` **6/6**;
- `infra/vps/test_recovery_retention.py` 17/17; `legalInterimNotices` 5/5;
- the secret scan and its self-test pass.
- **Not run here:**
  - the frontend lint and build: `check_go` allows only `admin-portal-build` and `backend-dependency-update` in this task. The client tree is unchanged from R2.1 apart from the valid JSON data in `catalog.json`.
  - **GitHub CI results:** no token in relay turns. The push of `server/platform-sweep-22-r` starts the full run on the exact head, and `rel.mjs ci` gates on it at P0. If the coordinator can read the run, it confirms every job green before the grant.

## 8. Review response: the iMac's CHANGES-REQUIRED on `3bcc2c80` (#1643; register PS-SAFE-API-723/724, PS-SEC-API-725, PS-FUNC-API-726, PS-SEC-DB-727)

This addresses exactly the five findings (`imac/server-review-3bcc2c80.md` @ `6fb69eed`, sha256 `cd502f19…`). Every accepted facet the review carries is unchanged except where a fix touches it, as named below. The new source is pushed to `server/platform-sweep-22` and `server/platform-sweep-22-r` (same head). This head is not assembled.

### R1 (P0, PS-SAFE-API-723): an incomplete or unavailable withhold list authorized bytes. FIXED

- **Database (migration 24):** `media_object_withholds_v1()` now returns **one scalar jsonb envelope** `{contract: "media-withholds-v1", complete, count, items: [[bucket, key]]}`. The count and the list come from the same statement snapshot. It is never a row set, so a gateway cap cannot clip it. Over 10,000 active withholds it answers `complete: false` with no items.
- **API (`withheldObjects.js`):** the set is trusted only when the contract matches, `complete` is true, and `items` holds exactly `count` distinct, well-formed pairs.
  - Anything else is **unknown**: an error, a missing function, a non-object or bare row array (the 206/Content-Range case), a clipped list, a contract mismatch or a malformed pair.
  - The last good set is kept for at most 60 s; then every byte path refuses.
- **The compatibility path is removed:** a missing function is unknown both at start and after a known withhold.
  - **The explicit boundary:** migration 24 is applied before the 2.2 API deploys, and the API is rolled back before migration 24. A pre-migration API never runs this code.
- **Tests (`cs6ObjectFence.test`):** every invalid envelope shape; a missing function before and after a known withhold, which stays withheld until the stale limit and then refuses; and **real Supabase JS over mocked HTTP**, where 1,001 items in the envelope are read whole while a capped 206 row set (`0-999/1001`) is unknown.
- **Database proof (`mediaRecheck.pgproof`):** the envelope shape, and the cap (10,002 active → complete false, no items).

### R2 (P0, PS-SAFE-API-724): the moderator blur path bypassed the fence. FIXED

- **`subjectMediaReviewService.js` `sendBlurred`** (both subject and admission review):
  - the fence is checked **before the download and render**, and **again before the first byte**, after `stillServable()`, so a withhold that lands during the render stops the bytes;
  - an unknown answer refuses;
  - the root-only reveal and the child-safety denial rules are unchanged (reveal streams through the fenced streamer).
- **The inventory found one more byte path:** the DM forward (`messagingService.js` `readForwardSourceBytes`) copies a source attachment's bytes into a new message. A withheld source is now a definite refusal (`invalid_media_bytes`); unknown is retryable (`media_upload_transient`) with nothing read.
- **Tests:**
  - `subjectMediaReview.test` (node:test) **29/29**, including withheld (no download, render or stream), unknown, in-flight withhold (checked twice, refused), a not-withheld control (served blurred) and the admission blur path with all three answers.
  - **Negative control:** with the two fence lines removed, the 4 refusal tests fail.
  - `cs6ObjectFence.test` gains a **download inventory**: every direct storage `.download(` in the backend is classified. Internal sites: evidence, re-check, scan parts, stage verification and `readResourceObject`. Byte paths: blur and forward, each checked to call the fence before the download. An unclassified new site fails the test.

### R3 (P1, PS-SEC-API-725): room status returned private content without current read authority. FIXED

- **`getRoomOperationStatus`** returns a committed message's content only after the **same current read checks as an ordinary room read** (`roomOperationReadState`):
  - room or channel coordinates: `resolveChannelHubChatAuthority(action: "read")`, with the reader's current membership persona equal to the message's persona;
  - a predefined Verse: the reader's current persona there equal to the message's;
  - then the moderation read filter.
- Otherwise: **410 `operation_committed_unavailable`** `{code, committed: true, operationId}` with no content, routing or persona (never resend).
- An authority that cannot answer is **503** (`operation_status_unavailable`, Retry-After), never "not found".
- Cancel and the in-send replay (after the send authority) are unchanged.
- **Contract `cs6-room-retry-2026-11-01.3`** (410 meaning extended; `operationId` added; examples regenerated). Client impact: treat 410 as committed and unavailable. No new state.
- **Tests (`cs6RoomStatusAuthority.test`, 5/5):** a control (predefined and room); left or kicked, closed channel and lost access; wrong persona (room and predefined) and no persona; a removed or quarantined message; authority unavailable (503).
  - **Negative control:** with the gate disabled, all 5 fail.

### R4 (P1, PS-FUNC-API-726): a deleted Hub receipt became permission to resend. FIXED

- **Migration 25 `PLATFORM_SWEEP_2026-11-01_25_hub_receipt_tombstones.sql`** (sha256 `f744e61fa19a80bffa393e150a826486ca216364913d9a5251e7fd67659cb3f7`; rollback `4d1adc26e16c640903558d6424ce5ab8ef080036628a7f88dff1de059b2c585d`). Pre-approved; **SENSITIVE**: two triggers on the existing `channel_hub_send_receipts`, and no existing row, column, grant or RLS changes.
  - `channel_hub_send_receipt_tombstones` holds actor, Verse, action, room, channel, persona and times; no message id, no content. RLS is on; service_role has SELECT only.
  - **BEFORE DELETE** writes the tombstone in the deleting transaction, for every deletion path (message delete, Verse cascade). The exception is an account in its purge (`account_deletion_requests.status = 'purging'`), and the deletion manifest purges that account's tombstones.
  - **BEFORE INSERT** refuses a receipt for a tombstoned action (`R4A04`), so the send function's whole transaction rolls back and the deleted text is never written again.
  - Both triggers take one advisory lock per (actor, Verse, action), which orders a deletion against a concurrent replay.
  - The rollback is lock-first and refuses once any tombstone exists.
- **API:**
  - `sendReceiptLookup.js` reads the tombstone after the receipt. A tombstone answers **`committed_unavailable`, reason `message_deleted`** (`exactReplayAllowed: false`), after the target and persona checks.
  - An unreadable or missing tombstone table is a temporary 503. `not_received` is now **proven absence**: no receipt, no tombstone, no held record.
  - The send path maps `R4A04` to **410 `CHANNEL_HUB_SEND_COMMITTED_UNAVAILABLE`** (definite).
  - The deletion manifest gains PURGE for the tombstones.
- **Contract `cs6-hub-receipt-2026-11-01.2`**, with 26 code-generated examples (3 new).
- **Database proof (`hubReceiptTombstones.pgproof`, 6/6, in CI):** the lost response → deletion from another session → status → attempted replay sequence, text-only, where the replay writes **nothing**; another action is unaffected; never-sent is not_received; a purge leaves no tombstone; **the race** (a replay waiting on the action lock, then refused); a **negative control** without the lock that recreates the receipt; and the rollback refusal and cycle.
- **API tests (`cs6HubReceiptLookup.test`, 11/11):** the deletion sequence over the lookup, only proven absence allows a replay, and the `R4A04` mapping.

### R5 (P2, PS-SEC-DB-727): re-withholding erased the release audit. FIXED

- **Migration 24** adds `media_object_withhold_events`, which is **append-only**: a trigger refuses UPDATE or DELETE for every role, the owner included, and no API role has any privilege.
  - `finish_media_recheck_v1(..., 'match')` appends a `withheld` event (actor `recheck:<worker>`, digest).
  - `release_media_withhold_v1` appends a `released` event (database user, note).
  - The current-state row stays as it was.
- **Database proof:** two complete withhold and release cycles leave 4 events in order, with actors, notes and digest. Owner UPDATE and DELETE are refused (42501, append-only), and service_role can neither read nor insert. The rollback also refuses once events exist.

### Migration 24 after the corrections

- sha256 `a9611a7201930df75fcbd05338c7b2fe6b697646a371cfa2a80bc1a94395532b`; rollback `cba9a671da77cb5aa71fce27025af674de9b82d994ae0bbfa8d7948ee88fe0b5`. It was `4be16a75`/`7593a78d` at `3bcc2c80`.
- `mediaRecheck.pgproof` **16/16** (R1 and R5 steps added; the negative control's LOCK removal now covers the two-line statement and asserts it).

### Bindings and checks

- **Refreshed** (changed bound files only): `accountDeletion.js` `24f47473` → `724d56af`, `messagingService.js` `5769292b` → `d57dbd67`, `verseService.js` `2a7abbe5` → `dc199cd3`. **349/349, `activationAllowed=false`**; `checkLegalRelease` shows only the 4 inherited issues. Android's request is unchanged (15/15 current; §7.2).
- **Checks:**
  - whole vitest **3779/3779**, 265 files; `check:syntax` 0; `ciGate.test` 11/11;
  - **all 15 CI pgproofs** (268 checks), including `mediaRecheck` 16 and `hubReceiptTombstones` 6;
  - worker `--ci` 6/6; node:test `subjectMediaReview` 29/29, `accountDeletionReauth` 7/7, `msgMediaSafetyRelease` 14/14, `modMediaSafetyNormalizer` 11/11;
  - environmental node:tests identical on `3bcc2c80` (`phase8bClosureFixes` 6/1 and `phase6DmStack` 0/1 checked on a git archive of `3bcc2c80`; `mobileRetention.proof`, `mainAcceptanceContent`, `publicationGateEdits` and `verseReadRule` are the known environmental ones);
  - secret scan passed.
- **Deploy units now:** the API, the embed worker, **migrations 22, 23, 24 and 25** (24 before the API; 25 before the API), the web (the notice) and the data-host 036 steps. Migration 25 needs its D-066 runtime read (service_role SELECT on the tombstones).

## 9. Second review response (iMac #1653 on `9c0e35bd`) and android's binding fold (#1651)

The iMac's second review (`imac/server-review-9c0e35bd.md` @ `cbafe25b`, sha256 `6cb5b1de…`) accepted R1, R2 and R5 and left two P1 defects open: R3 (725) and R4 (726). This addresses exactly those two, and finishes the binding fold the interrupted contract-request turn (#143) had started. The working tree was verified first: the fold was complete, exactly three entries and nothing else.

### The binding fold (android #1651, `a9f04301`)

- android's cumulative 17-entry `legal-binding-request.json` (sha256 `32dc8c37…`) at `a9f0430167c925f5281dff0b3f86a16d86afc026`: **17/17 entries now equal bound = required = the file at that commit.**
- **Three entries changed:** `rora-frontend/src/axios.jsx` `312fc983` → `ba92354f`, `rora-frontend/src/pages/legal/UpcomingPolicy.jsx` `711c38a0` → `1aff83b3`, `rora-frontend/src/main/messages/lib/nativeAttachmentActions.js` `5b069bd0` → `03324afc`. Nothing else changed; `activationAllowed=false`.
- `UpcomingPolicy.jsx` (android's change) renders the interim notices listed for the upcoming document (the optional finding from §4.7). The owner-granted v2 summary text is unchanged.
- **Integrity:**
  - The **combined tree** (this source plus android's three files at `a9f04301`) gives **349/349**, `activationAllowed=false`.
  - **The server-only tree reports exactly those three source mismatches.** The server does not carry android's client files; the single-writer rule applies and the instruction was bindings only. **The Legal Artifact Integrity CI job on this server-only `-22-r` head therefore fails on exactly those three files**, and is green on the combined tree (assembly). See UNRESOLVED.

### R3 (725), round 2: the moderation redaction was discarded. FIXED

- `ownerRoomOperationMessage(messageId, userId)` now returns **the moderation read filter's projection**: exactly what an ordinary room read gives that viewer (`removed_notice` redacted for the owner, `stripped` for anyone else, the owner's `under_review_notice`), with the owner's admission view added on top. **The raw row is never projected after the check.** The filter withholding the message gives 410 committed-unavailable.
- Both callers use it: the status read **and the in-send replay** of the same key. The current authority and persona checks from round 1 are unchanged.
- **Contract `cs6-room-retry-2026-11-01.4`** (examples regenerated). Client impact: read `message._moderation.viewerVisibility` as on the room read.
- **Tests (`cs6RoomStatusAuthority.test` 10/10)** run through the **real** read filter with a mocked moderation repository: removed (owner) is `removed_notice` with the original text absent from the whole body; stripped; under review; normal content; and the replay after removal (redacted, nothing written). **Negative control:** projecting the raw row again fails 4 of 10.

### R4 (726), round 2: actions deleted before migration 25 were "safe to resend". FIXED

- **No server-side boundary can prove "never received" for a client-generated action key.** A receipt deleted before migration 25 left no evidence, and even a post-migration attempt journal cannot exclude a key committed and deleted before it.
- So **absence answers `unknown` (reason `unproven_absence`) and never `not_received`.** `exactReplayAllowed` is now always false. Tombstones (`committed_unavailable`, `message_deleted`) and the `R4A04` refusal after migration 25 are unchanged.
- **Contract `cs6-hub-receipt-2026-11-01.3`:** `not_received` is reserved and no longer answered (examples regenerated). Client impact: a lost send whose status is unknown is never replayed automatically; the client may offer the user to send it again as a NEW message.
- **Tests:**
  - `cs6HubReceiptLookup.test` 12/12: the rollout sequence (committed → deleted without a tombstone → unknown, recovery kept); the never-sent control (unknown); unreadable tables 503; and no scenario allowing a replay. **Negative control:** with absence answering `not_received`, 4 of 12 fail.
  - `hubReceiptTombstones.pgproof` **9/9**, with the exact migration and rollback files. **Before migration 25:** commit, lost response, delete from another session. **After:** the table is empty for it, status is unknown and the recovery writes nothing. The genuinely-new never-sent control is unknown, and every post-migration step is kept (tombstone and replay refused, race and negative control, purge, rollback).
- Migration 25's header comment was corrected (comments only). It is now sha256 `a36b728d96be841073c3364c5b169b1ea8f24178fd8d14e37edd42249ddc75ac`; the rollback is unchanged (`4d1adc26…`).
- **Option for the coordinator (not built, not needed for safety):** if automatic exact replay is wanted later, the only authoritative boundary is **server-issued action keys** (a key minted by the server after the migration is provably fresh). That is a protocol change for android.

### Bindings and checks

- **Refreshed:** `verseService.js` `dc199cd3` → `e84645e9` (R3), plus the three-entry fold above. `sendReceiptLookup.js` and `roomOperation.js` are not bound.
- **Checks:**
  - whole vitest **3785/3785**, 265 files; `check:syntax` 0; ciGate 11/11;
  - **15/15 CI pgproofs (271 checks)**, including `hubReceiptTombstones` 9 and `mediaRecheck` 16; worker `--ci` 6/6;
  - node:test `subjectMediaReview` 29/29, `msgMediaSafetyRelease` 14/14, `accountDeletionReauth` 7/7.
- **Accepted and unchanged facets:** R1, R2 and R5; migration 24 (`a9611a72`); migrations 22 and 23; the post-migration tombstone and race facets.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-source.md
