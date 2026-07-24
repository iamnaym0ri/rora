# Variant Layer Phase 4A-R4A — Reliable Send Authority Report

**doc_key:** `variant_layer_phase_04a_r4a_codex_reliable_send_authority_report`

**Status:** YELLOW — durable text-send core is implementation-complete and locally proven; attachment lifecycle requires a director/product storage decision

**Prepared:** 2026-07-22 PDT

**Binding brief:** `docs/parking3.md`

**Baseline branch / HEAD:** `main` / `29a940c695ee466640317282e194dcf522d47e15`

## 1. Executive verdict

R4A now has a server-authoritative, durable, retry-safe **text** send lane. One deliberate client action creates one UUID; every retry reuses that UUID and its frozen target/text/reply snapshot. The additive JSON route resolves the authenticated actor through the existing shared Channel Hub authority boundary, rechecks the relational authority inside one PostgreSQL transaction, serializes the actor+Verse+action scope with a transaction advisory lock, atomically inserts one canonical `verse_chat_messages` row and one content-minimal replay receipt, and returns a bounded created/replayed receipt carrying the canonical message UUID.

The reliable lane survives a lost HTTP response, concurrent identical requests, concurrent conflicting requests, new Node processes, account/Verse/target changes, client aborts, offline transitions, malformed receipts, and explicit retries without creating a second message. The existing selected-stage source remains the only committed-message history/poller. The frontend controller holds only bounded memory-only drafts, one pending presentation record per retained scope, and canonical message IDs used for reconciliation. It is deliberately not mounted by `SwitchboardRuntime`; live Send, Retry, and Attach controls remain honestly unavailable until R4B.

The text core is **GREEN within its bounded scope**. Overall R4A is recommended **YELLOW**, as required by the brief, because the repository's current attachment path has no actor/action-bound stage ledger, private-object finalization fence, expiry/compensation worker, or committed-object protection. R4A therefore rejects every attachment reference after authority and before mutation. It does not upload, persist, or claim an attachment URL. Section 15 is the required attachment decision packet.

No production read/write, authenticated production session, migration apply, flag/presentation change, deployment, commit, push, or composer activation occurred.

## 2. Baseline, lineage, and predecessor posture

The recorded pre-edit baseline was:

- Branch: `main`.
- HEAD: `29a940c695ee466640317282e194dcf522d47e15` (`docs(channel-hub): record R2 wall read-model gate`).
- R1A: `2fb4214056fa6d1cd14feb3f4463a7b075f96318`, proved in predecessor reporting as an ancestor.
- R1B: `30e0347b`, proved as an ancestor.
- R2 implementation: `a6c518a05d383e33cf05baef4c018f8bf9f7fb31`, proved as an ancestor.
- R2 query proof: `4d28342cfc075ff0c9612ae4aa4a676da843b3ac`, proved as an ancestor.
- R3A and R3B were accepted, uncommitted predecessor inputs in this working tree. Their source, tests, evidence, and reports were preserved.

No history-rewriting or worktree-discard action occurred. In particular, R4A did not reset, clean, stash, checkout-discard, amend, stage, commit, push, or deploy.

## 3. Dirty-worktree and ownership classification

### 3.1 Pre-existing owner/user changes preserved

Before R4A, the worktree already contained modified documentation and accepted implementation paths:

- Modified documentation: `docs/designSpecs.html`, `docs/instructions.md`, `docs/parking2.md`, `docs/parking3.md`, and `docs/parkingLot.md`.
- Modified frontend predecessor paths: `Verse.jsx`, `channelStageBlock.jsx`, `chatBlock.jsx`, and `verseNav.jsx`.
- Untracked predecessor reports/evidence: Phase 03 confirmation, R0/recon/security reports, R3A/R3B reports and evidence, production security certification, and related assets under `docs/reports/self-verse-variant-layer/`.
- Untracked accepted R3 paths: the Switchboard component tree, runtime tree, integration/visual harnesses, and visual specs.

Those paths remained owner-owned. R4A made one wording-only change in the accepted untracked `SwitchboardRuntime.jsx` to describe the prepared-but-unmounted text controller and the attachment storage decision. It did not take over the R3 runtime, visual evidence, or shared frontend integration changes.

### 3.2 R4A-owned paths

R4A owns:

- `backend-logic/scripts/sql/2026-07-22_variant_layer_phase4a_r4a_reliable_channel_hub_send.sql`.
- `backend-logic/verseArch/channelHub/send/`.
- `backend-logic/tests/channelHubReliableSendService.contract.mjs`.
- `backend-logic/tests/channelHubReliableSendHandler.contract.mjs`.
- `backend-logic/tests/channelHubReliableSendPgProof.mjs`.
- `rora-frontend/src/blocks/features/channel-hub/runtime/send/`.
- Narrow additive schema exports in the existing backend/frontend `sendIdempotencySchemas.js` and `sendRetryContract.js`.
- One additive router import/mount in `backend-logic/verseArch/verseController.js`.
- This report.

The legacy `ChatBlock::send()` implementation and `/verses/chat/send` route were not edited.

## 4. Sources read and conflict order

The implementation followed the mandatory reading set before mutation: `AGENTS.md`; the complete R4A brief; `variantContext.md`; corrected blueprint and decisions; master instructions; `designSpecs.html`; R0, R1A, R1B, R2, R3A, and R3B reports; recon and security reports; the actual legacy frontend send and selected-stage owners; backend route/middleware/service/model/authority/storage code; schema and SQL definitions; current rate-limit/logger/moderation patterns; and predecessor tests.

Conflict order used: direct R4A brief → current AGENTS/repository rules → locked decisions/blueprint and R0/R1 contracts → verified source/schema behavior → predecessor reports/master packet → historical prose.

One repo-rule conflict was resolved explicitly: the repository normally applies small Supabase migrations directly to production, but this R4A brief expressly forbids production access and requires a repository migration plus disposable PostgreSQL proof. The narrower R4A no-production rule controlled. The migration exists only as an unapplied repository artifact.

## 5. Complete pre-edit send and storage map

### 5.1 Frontend

The legacy send owner was `ChatBlock::send()`:

1. It created `tmp-${Date.now()}` as a local optimistic ID.
2. It appended that optimistic row to local message state immediately.
3. It cleared text, files, and reply state before the server result.
4. It sent either JSON or multipart data to `POST /verses/chat/send`.
5. It ignored the success response body and refreshed through `loadMessages()`.
6. A thrown request error was swallowed; the optimistic row could remain until a later refresh/remount.

There was no stable action identity, server receipt validator, durable duplicate suppression, same-key retry contract, or explicit ambiguous-result state. Target changes cleared the legacy local composer state.

The canonical committed read owner was and remains:

`ChannelStageBlock -> ChatBlock::loadMessages()`

It fetches/polls the selected stage and eventually exposes the canonical database message UUID. R3B already protected it with exact source keys, request generations, and abort handling. R4A did not create a second message array, poller, presence owner, or read endpoint.

### 5.2 Backend

The legacy mutation path was:

`global CSRF -> requireAuth -> vchat rate limit -> multer memory upload -> Zod validation -> attachVerseRuntimeContext -> verseService.sendChatMessage`

For explicit room/channel coordinates, `sendChatMessage` used `createChannelHubChatAuthority` to bind the active Verse, exact room/channel hierarchy, active membership/normalized role, private-room admission, write/posting policy, membership-owned Verse subaccount, and exact reply target. It then optionally uploaded the first file and inserted through `sendRoomMessageByRoomId`. Its response was legacy-shaped `{ message, routing }` and unkeyed requests could duplicate after a lost response.

### 5.3 Database

`verse_chat_messages.id` is the stable UUID read by the selected-stage owner. Before R4A there was no request/action key column, durable receipt table, unique action constraint, or transaction wrapper joining idempotency state to the message insert.

The existing message row stores `media_url` and `media_type`; it does not bind an object to actor, Verse, action, expiry, finalization state, or cleanup ownership.

### 5.4 Storage/attachments

The current legacy multipart lane authorizes the target before upload, which is a useful safety floor. After authority, it persists only the first uploaded file through `uploadChatAttachmentWithFallback` into either the configured Supabase bucket or a permanent local fallback path, then stores a public-ish URL on the message. The route accepts multiple files, but the service selects one primary file. There is no staging table, opaque actor/action-bound object identity, promotion/finalization transaction, expiry, orphan sweeper, partial-set compensation, signed-on-read contract, or committed-object deletion fence.

This topology cannot meet the R4A attachment invariants without a new storage subsystem and product choices. Reusing it would make replay re-upload or persist an unsafe long-lived URL.

## 6. Threat model and locked invariants

The design assumes:

- clients can edit bodies, targets, replies, attachment metadata, and UUIDs;
- requests can race across Node instances;
- a client can lose a response after database commit;
- abort does not imply server rollback;
- membership, room, channel, recipe, sender, policy, or reply truth can change between the Node authority read and database mutation;
- browser state can outlive a target view but may not cross account/Verse/channel scope;
- database, network, response parsing, and post-commit moderation can fail independently;
- API roles must not read the durable receipt ledger or call its wrapper directly except through the backend service role;
- attachment/object-store effects are external to relational rollback.

Locked invariants:

- Actor identity comes only from authenticated server context.
- URL/body coordinates never authorize; both shared authority and the SQL fence bind exact hierarchy.
- One deliberate action has one UUID and frozen semantic payload.
- Same actor+Verse+UUID with the same fingerprint returns the original message; a different fingerprint is a terminal conflict.
- Message and receipt are one relational transaction.
- No message/storage/audit/notification mutation occurs before target authority.
- Replays do not insert, moderate, finalize, notify, or charge twice.
- A receipt is not display success; the canonical selected-stage message UUID must appear before settlement.
- Draft/action state is bounded and memory-only.
- Attachments are rejected unless their complete lifecycle is authoritative.
- Legacy remains reachable and Switchboard remains inactive in R4A.

## 7. Alternatives considered and chosen design

### 7.1 Evolve `/verses/chat/send`

Rejected for R4A. That route is multipart-capable, has a broad legacy body/response contract, accepts unkeyed callers, and owns storage fallback behavior. Requiring the R1 action contract there would break legacy callers; silently assigning idempotency keys would imply guarantees callers cannot retry; mixing keyed JSON and unkeyed multipart in one handler would make ordering and attachment replay hard to audit.

### 7.2 Application-memory or Redis duplicate suppression

Rejected. Neither survives process restart nor provides atomicity with `verse_chat_messages`. A lost response handled by another instance could still duplicate.

### 7.3 Add an action column directly to `verse_chat_messages`

Rejected. It would broaden the canonical message row with client protocol state, require nullable compatibility semantics for every legacy message, and would not retain a minimal replay contract independently from future message presentation changes.

### 7.4 Add a durable receipt ledger and atomic wrapper

Chosen. The ledger stores no body, filename, URL, policy, profile, or permission projection. A service-role-only wrapper validates current relational authority, serializes the scoped action, and inserts message+receipt atomically. The existing message table/read path remains canonical.

### 7.5 Additive reliable route

Chosen as the safest compatibility seam:

- strict JSON only;
- exact R1 action contract;
- explicit auth-only route registration and rate limit;
- one new handler/service/model/RPC mutation chain;
- legacy multipart body/response/storage behavior untouched;
- no reliable-send logic duplicated in the route or frontend.

“One mutation implementation” applies to the new reliable protocol: the route and handler do not insert directly, and every reliable create/replay goes through `createReliableSendService -> reliableSendModel -> apply_channel_hub_message_send`. The pre-existing unkeyed legacy compatibility lane remains unchanged, as the additive-route clause requires.

## 8. Exact production flow

The dormant frontend transport will call:

`POST /verses/:id/channel-hub/messages/send`

The ordered flow is:

1. The existing application-wide double-submit CSRF middleware validates state-changing requests.
2. `requireAuth` validates the session/account and supplies `req.user.id`.
3. `reliableSendRateLimit` applies the existing keyed rate-limit pattern at 60 requests per 60 seconds and returns `Retry-After: 60` on denial.
4. The existing `validate()` middleware strictly parses the JSON action and replaces `req.body` with parsed data.
5. `attachVerseRuntimeContext` derives server context; the handler prefers `req.verseCtx.userId`, then `req.user.id`.
6. `createReliableSendService` normalizes the route actor/Verse and requires the body Verse to match the route Verse.
7. The shared `createChannelHubChatAuthority` binds active Verse, room, channel, membership/role, private membership, write/posting policy, sender subaccount, and reply.
8. The active `channel_hub` recipe instance and any channel instance binding are checked.
9. Attachment metadata is rejected after authority and before mutation; text is trimmed and validated.
10. The server derives a SHA-256 semantic fingerprint.
11. `reliableSendModel` invokes the one Supabase RPC.
12. The SQL wrapper repeats relational authority to close read/mutation races, locks actor+Verse+action, checks replay/conflict, and atomically inserts the canonical message and receipt when new.
13. The service validates exact committed target and builds the strict receipt.
14. Only a newly created result invokes the existing moderation hook. Replays skip it. Hook failure is logged content-free and cannot convert a committed message into a false 5xx.
15. The handler logs only coarse outcome and duration bucket and returns the receipt.

## 9. Authority-before-side-effect proof

The service test proves order `authority -> recipe -> commit -> created hook`. Valid attachment metadata follows `authority -> recipe -> reject`, with zero model or storage call. Malformed/path-mismatched input stops even earlier. The model has one mutation method and the handler obtains actor identity from server context.

The database wrapper independently rechecks:

- active, non-predefined Verse;
- exact active room under that Verse;
- exact active channel under that room and Verse;
- active `channel_hub` recipe instance and optional channel instance match;
- active actor membership and known owner/mod/member role;
- membership sender ID equals the supplied authoritative sender;
- subaccount belongs to the actor and Verse;
- private-room admission unless owner;
- `members`/`mod`/`owner` write policy and owner-only announcements;
- exact room/channel reply binding.

This second fence covers an authority row changing after Node resolution but before commit. It returns typed, content-free SQLSTATE families. The only pre-authority state changes are the existing auth/rate-limit mechanics; there is no chat message, receipt, object, audit, notification, or moderation effect before target authority.

## 10. Wire contracts

### 10.1 Request

```json
{
  "version": 1,
  "actionKey": "uuid",
  "target": {
    "verseId": 41,
    "roomId": 7,
    "channelId": 9
  },
  "body": "bounded text up to 2000 characters",
  "replyToMessageId": null,
  "attachments": []
}
```

The object and target are strict. IDs are positive safe integers; action/reply IDs are UUIDs; attachments retain the locked R1 maximum-one metadata shape but every nonempty set is currently refused. Sender and actor are not client fields.

### 10.2 Success/replay receipt

```json
{
  "version": 1,
  "actionKey": "uuid",
  "status": "created",
  "messageId": "canonical-message-uuid",
  "createdAt": "2026-07-22T12:00:00.000Z",
  "replayed": false,
  "retryable": false,
  "target": {
    "verseId": 41,
    "roomId": 7,
    "channelId": 9
  }
}
```

`status` is exactly `created` or `duplicate`. `duplicate` requires `replayed:true`; `created` requires `replayed:false`. The client rejects extra fields, mismatched action/target, invalid IDs/timestamps, or contradictory replay truth. The receipt contains no message body, actor/sender/profile, policy, storage path/URL, permission object, token, or raw row.

## 11. Typed error and retry classification

| Server/input family | HTTP | Frontend category | Retry rule |
|---|---:|---|---|
| Strict validation / invalid action | 400 | `invalid_or_rejected` / `invalid_action` | Terminal; edit/new action only after explicit abandon. |
| Missing/invalid session | 401 | `unauthenticated` | Terminal until session owner restores auth. |
| CSRF invalid | 403 | `csrf_rejected` | Terminal for this action attempt. |
| Access/write policy denied | 403 | `access_denied` | Terminal; no client role inference. |
| Target/reply/recipe unavailable | 404 | `target_unavailable` | Terminal/navigation change. |
| Attachment requested | 409 | `attachment_unavailable` | Terminal; attach remains unavailable. |
| Same scoped key/different fingerprint | 409 | `idempotency_conflict` | Terminal integrity error; never generate a replacement key silently. |
| Rate limit | 429 + bounded Retry-After | `rate_limited` | User Retry with same frozen action only after deadline. Known not sent by this route. |
| Database/authority availability | 503 | `temporary_unavailable` | Ambiguous/retryable with same action. No automatic loop. |
| Network/cancel after dispatch | no trusted status | `network_ambiguous` / `cancelled_ambiguous` | Same-key explicit Retry after reconnect/return. |
| Malformed 2xx receipt | client-side | `receipt_invalid` | Ambiguous; same-key Retry because commit may exist. |

Transport classification forwards no response body or backend detail. The controller has no automatic retry timer. Retry-After is capped at 60 seconds, stored as a deadline against an injected clock, blocks early retry, and requires an explicit user Retry once elapsed.

## 12. Durable idempotency semantics

### 12.1 Scope and fingerprint

The primary key is `(actor_user_id, verse_id, action_id)`. The same UUID may safely exist for another actor or another Verse. Within one actor+Verse scope, reusing it for another target conflicts because target is fingerprint-bound.

The deterministic SHA-256 fingerprint binds:

- protocol version;
- authenticated actor;
- Verse/room/channel;
- server-resolved sender subaccount;
- constant message kind `channel_text_v1`;
- normalized text;
- reply UUID/null;
- ordered attachment identity/name/media metadata (reserved; current accepted set is empty).

The database never trusts a client-computed fingerprint. Only the backend service role can invoke the wrapper.

### 12.2 Transaction and replay

`pg_advisory_xact_lock(hashtextextended(actor:Verse:action))` serializes competing transactions across application instances. After the lock:

- existing same fingerprint returns the original message ID/timestamp/target with `replayed:true`;
- existing different fingerprint raises `R4A01` before any insert;
- absent receipt inserts message then receipt in the same transaction.

A message-insert failure creates neither row. A receipt-insert failure rolls back the preceding message. There are no relational audit/notification effects in the wrapper. The post-commit moderation hook runs only for the transaction that received `replayed:false`; a durable replay skips it.

### 12.3 Lost response, restart, and retention

The proof drops the first response, reconnects through a separate call, and obtains the original canonical message with no second row. Concurrent connections prove multi-instance behavior. Because the receipt is PostgreSQL state, a Node restart does not affect replay semantics.

Retention is intentionally **indefinite in R4A**: no cleanup job or TTL can make a valid late retry unsafe. This is the safest correctness policy until product defines a maximum retry window and message deletion semantics. The target index supports operational inspection and the primary key supports replay lookup. Future retention work must preserve a durable tombstone for every still-valid action key; it may not simply delete receipts. `message_id ON DELETE RESTRICT` intentionally prevents a future message deletion path from silently destroying replay authority. Edit/delete/purge is outside R4A and must account for this ledger.

## 13. Migration inventory and posture

Migration:

`backend-logic/scripts/sql/2026-07-22_variant_layer_phase4a_r4a_reliable_channel_hub_send.sql`

SHA-256:

`aff50426418e75736e80f1e5170c0960056b098a081f44f3225ce32fad0f4e76`

Properties:

- forward-only and transaction wrapped;
- `lock_timeout = 5s`, `statement_timeout = 60s`;
- no existing-row backfill or DML;
- reapplicable with `IF NOT EXISTS` and `CREATE OR REPLACE FUNCTION`;
- no new sequence;
- pinned function search path `pg_catalog, public`;
- one backend-only receipt table;
- one target/time index plus primary-key and unique-message indexes;
- one exact function signature; no obsolete overload exists in the clean/upgrade fixtures.

### Table

`public.channel_hub_send_receipts`

It stores actor, Verse, action UUID, SHA-256, room/channel/sender IDs, canonical message UUID, and canonical creation timestamp. It stores no content or attachment metadata/URL.

RLS is enabled and forced. `PUBLIC`, `anon`, `authenticated`, and `service_role` have no direct table privileges and there are no client policies.

### Function

`public.apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid)`

It is `SECURITY DEFINER`, search-path pinned, revoked from `PUBLIC`/`anon`/`authenticated`, and executable only by `service_role` when that role exists. The service role still has no table DML/SELECT.

The migration was **not applied to production**.

## 14. Disposable PostgreSQL proof

`channelHubReliableSendPgProof.mjs` created separate clean-install and production-shaped upgrade databases under `/tmp` using real embedded PostgreSQL 18.4. Final result: **40 passed, 0 failed**.

Proved:

- clean install and wrapper existence;
- clean reapply idempotency;
- upgrade with digest/count equality for all existing fixture rows;
- upgrade reapply with the same zero-change digest;
- first create and one receipt;
- same key/same fingerprint replay;
- lost-response replay without a second message;
- edited fingerprint conflict without mutation;
- same actor+Verse key/other target conflict;
- concurrent identical requests: one created, one replayed, one message;
- concurrent different fingerprints: one winner, typed loser, one message;
- same UUID independently scoped by actor;
- same actor+UUID independently scoped by Verse;
- cross-Verse hierarchy, foreign sender, foreign reply, member/mod policy, announcement, private-room, and malformed numeric denials;
- moderator and owner positive controls;
- injected message-insert failure leaves no message/receipt;
- injected receipt-insert failure rolls back the message;
- forced RLS and exact grants;
- service-role wrapper execution without table DML;
- anon direct-table denial;
- primary-key index in scoped replay plan.

Expected PostgreSQL error lines in the test output are the negative/failure-injection assertions, not failures.

## 15. Attachment lifecycle decision packet

### 15.1 R4A result

Attachment result: **YELLOW / honestly unavailable**.

The frontend `selectAttachments()` throws `attachment_unavailable`; `attachControl` is `honestly_unavailable`; the pure transport refuses nonempty attachments; the service reauthorizes a structurally valid attachment request and then rejects it before model/storage mutation; the RPC writes `media_url = NULL` and `media_type = NULL`.

Therefore the following adversarial cases have a safe current answer: foreign, expired, already-finalized, partial, retry-after-finalization, and cleanup-versus-committed references cannot reach the database because **no stage reference is accepted at all**. This is not a claim that lifecycle functionality is implemented.

### 15.2 Required schema

A later attachment tranche needs a backend-only table approximately containing:

- stage UUID;
- authenticated actor ID;
- Verse, room, and channel IDs;
- action UUID and ordinal;
- server-generated opaque object key (never client path/URL);
- allowlisted media class/type, byte size, and verified content hash;
- lifecycle status such as `initiated`, `uploaded`, `verified`, `finalizing`, `committed`, `expired`, `failed`;
- expiry and created/updated timestamps;
- committed canonical message UUID when bound;
- cleanup lease/attempt metadata that contains no private content;
- unique actor+Verse+action+ordinal and object-key constraints;
- relational hierarchy/FK checks and backend-only forced-RLS posture.

No signed URL belongs in the canonical row. Signed read access must be generated by the existing authorized message-read owner.

### 15.3 Required storage flow

1. A stage-init route authenticates, rate-limits, validates, and invokes the same shared Channel Hub authority before creating a stage row or upload grant.
2. The backend selects a private bucket and generates an opaque object key bound to the stage; the client never chooses a final path.
3. Upload occurs through a narrowly scoped signed operation or backend stream with size/type limits.
4. A verifier records actual bytes/hash/type; client-declared metadata is never final truth.
5. Reliable send fingerprints ordered verified stage UUIDs and immutable metadata.
6. Finalization takes a per-stage lock, proves actor/Verse/target/action/status/expiry, and binds message+stage state atomically or through a durable outbox/saga whose failure cannot claim message success.
7. Replay sees `committed` and never uploads, promotes, binds, scans, or charges again.
8. Read generates short-lived signed access only after current message/room authority.

### 15.4 Cleanup and compensation

- Uncommitted stages expire after a product-defined interval.
- A bounded worker claims expired rows in batches with `SKIP LOCKED`, deletes only the exact server-owned object key, and then tombstones/removes the stage according to retry retention.
- Validation/cancellation/network failure relies on expiry unless the server can prove no commit is possible.
- Partial multi-file failure leaves the action uncommitted and all unbound stages eligible for compensation; no subset appears as message success.
- A stage with `message_id`/`committed` is never eligible for orphan cleanup.
- Cleanup must re-read committed status under lock immediately before object deletion.
- Storage deletion failure remains retryable operational state; it cannot rewrite message truth.

### 15.5 Director/product decisions required

- private Supabase bucket versus another sanctioned private object store;
- removal policy for the current permanent local/public fallback in the reliable lane;
- maximum count (the locked request currently allows one), per-file/total bytes, media allowlist, and malware/content scanning requirements;
- whether finalization is in-place private-object binding or copy/promotion;
- stage expiry, committed retention, message deletion, legal hold, and moderation quarantine semantics;
- signed-read owner and duration;
- whether text-only R4B may activate while Attach remains disabled, or R4B must wait for the attachment tranche.

Until those decisions are made and the storage failure matrix is proven against a disposable object-store seam, Attach must remain unavailable and overall R4A cannot be GREEN.

## 16. Frontend controller state machine

The unmounted controller distinguishes:

- `idle`;
- `submitting`;
- `accepted_created`;
- `accepted_replayed`;
- `reconciling`;
- `settled`;
- `failed_retryable`;
- `failed_terminal`;
- `cancelled`;
- `offline_blocked`.

It is constructed with injected transport, clock, UUID generator, abort-controller factory, and draft memory. It exposes subscribe/get-view-model and typed lifecycle methods. No React, timer, persistence, Supabase, storage, or selected-stage fetch exists inside it.

### 16.1 One action, UUID, and frozen payload

`send()` creates a UUID only after exact scope, server-derived write availability, online truth, and valid nonempty draft pass. It normalizes and freezes action, target, and attachments. Draft clearing creates a new editable draft; it never mutates the in-flight snapshot. Double Send while active returns null. Retry passes the identical frozen object/key. A terminal action blocks a new edited send until explicit `abandon()`; a settled/cancelled action or explicit abandon permits a new UUID.

### 16.2 Draft and memory bounds

Draft key:

`accountId:verseId:roomId:channelId`

Maximum text is 2000 characters; attachment count is zero in the implemented lane; draft scopes are LRU-bounded to 8. Action scopes are also bounded to 8, and canonical reconciliation IDs to 200 per retained scope. Account/Verse changes, invalid scope/logout, and dispose clear inaccessible drafts/actions. Channel changes retain separate memory-only state without displaying it in another target.

No localStorage, sessionStorage, IndexedDB, service-worker outbox, or module-global queue is used.

### 16.3 Reconciliation

Before receipt, the one pending overlay is marked `dispatch_unconfirmed`; it is never labeled sent. A created/replayed receipt changes it to `sent_reconciling`. The action settles only when `observeCanonicalStage()` receives the exact Verse/room/channel and contains the canonical message UUID. Arrival before, during, or after receipt is handled idempotently. Another target is ignored. The view model exposes no message/history array and the controller adds no poller.

### 16.4 Scope changes, abort, and ambiguous commit

A target switch aborts the local transport, increments the response generation, and converts the old in-flight action to `scope_changed_ambiguous` in only its old scope. A late response cannot publish. Returning to that scope never auto-sends; explicit Retry reuses the old key. Account/Verse change clears all actor-scoped state. Presentation unmount must call `dispose()`; abort never claims server rollback. A canonically committed message may later appear through the existing stage owner without resurrecting pending UI in a foreign scope.

### 16.5 Offline/reconnect and cancellation

Known-offline Send creates a frozen local action but makes zero request and reports delivery `not_sent`. Reconnect makes no automatic request. Going offline after dispatch aborts locally and reports delivery `unknown`; explicit Retry after reconnect uses the same key. `cancel()` invalidates the response generation and reports local cancellation without claiming rollback. There is no persistent offline outbox and no retry hot loop.

## 17. R4B-safe view model and events

The controller view model includes only:

- phase and exact target IDs;
- bounded draft text/reply and empty attachment summaries;
- `canSubmit` derived from supplied write truth plus local validity/online/action state;
- `sendControl`, `retryControl`, and `attachControl` using the locked truth vocabulary;
- one pending overlay with explicit delivery truth;
- bounded created/replayed receipt;
- safe failure category/reason, ambiguity, delivery, and remaining Retry-After;
- attempt count and offline truth.

It exposes no actor/role/capability/config object, authority row, raw error/body, storage path/URL, token, or message history.

Typed methods are:

- `bindScope(scope, { isOnline, canWrite })`;
- `setDraftText(text)`;
- `setReplyTarget(messageId|null)`;
- `selectAttachments(files)` (currently throws unless empty);
- `send()`;
- `retry()`;
- `cancel()`;
- `abandon()`;
- `observeCanonicalStage({ verseId, roomId, channelId, messageIds })`;
- `setOnline(boolean)`;
- `setWriteAvailable(boolean)`;
- `refreshTime()`;
- `subscribe(listener)` / `getViewModel()` / `dispose()`.

## 18. Legacy compatibility

The legacy frontend still contains `const send = async () =>` and posts to `/verses/chat/send`. The backend still mounts `router.post('/chat/send', ...)` with its prior middleware and handler. R4A did not change the legacy schema, body, response, upload fallback, optimistic state, or service signatures.

The additive reliable route has no path collision. Existing handler integration passed 19/19 tests, including the legacy authoritative selected-channel send path. Source isolation proves both endpoints coexist and the legacy sender remains reachable.

Legacy remains intentionally **unkeyed and not claimed retry-safe**. R4B must call only the reliable transport for the Switchboard composer; fallback/legacy presentation continues using the legacy sender.

## 19. Security and adversarial matrix

| Case | Result / proof |
|---|---|
| Verse A path with Verse B room/channel | Refused by shared authority and SQL hierarchy proof. |
| Actor A with Actor B sender | Refused by membership sender and subaccount actor+Verse checks. |
| Missing/inactive/unknown membership role | Shared authority 14/14 suite fails closed; SQL accepts only active owner/mod/member. |
| Private-room outsider | Content-minimizing refusal; private member/owner positive controls retained. |
| member/mod/owner policies | Shared authority matrix and R4A PG mod/member/owner assertions pass. |
| Announcement owner-only | Member refused; owner succeeds in PG proof. |
| Inactive/missing Verse/room/channel | Shared authority fails closed; SQL requires active rows. |
| Foreign/mismatched reply | Shared resolver and SQL require exact room+channel. |
| Room-only/channel mismatch | Reliable schema requires a channel; missing/mismatched coordinates fail. |
| Zero/negative/exponent-string/overflow IDs | Strict service tests reject before authority; existing numeric resolver rejects mixed coercion; SQL rejects nonpositive values. JSON numeric exponent equal to an integer has the same parsed numeric value by JSON semantics. |
| Same key, different actors | Independent receipt/message; proved. |
| Same actor/key, different Verses | Independent receipt/message; proved. |
| Same actor+Verse/key, different target | Terminal conflict; proved. |
| Edited text/reply/sender/attachment | Fingerprint differs; pure fingerprint and SQL conflict proofs pass. |
| Double click/racing identical | Browser suppresses double submit; PG race creates one message. |
| Response lost after commit | Replay returns original UUID; no second message. |
| Restart/multi-instance | Receipt is durable PostgreSQL state; concurrent independent connections prove serialization. |
| Client abort while commit succeeds | Generation ignores stale completion; canonical stage remains final. |
| Account/Verse/channel switch | Exact-scope tests prevent cross-display/cross-submit; account/Verse clear. |
| Offline before/after dispatch | Zero request/not-sent versus ambiguous/same-key retry are distinct. |
| 429/503/reconnect | Retry-After deadline enforced; 503/network retryable; no automatic retry. |
| Malformed receipt | No false success; classified ambiguous and retryable with same key. |
| Canonical stage before/during/after receipt | All settle once by canonical UUID. |
| Foreign/expired/finalized attachment | No stage is accepted; zero storage/message effect. Functional proof deferred/YELLOW. |
| Partial attachment/finalization/cleanup | No attachment functionality claimed; decision packet required. |
| Legacy request | Route/source intact and handler regression passes. |

Denial responses use bounded codes/messages. Reliable-send logs include no IDs, content, filename, MIME, URL, body, token, config, or raw SQL/storage error.

## 20. Verification results

### 20.1 R4A-specific

| Command/suite | Result |
|---|---|
| Reliable service contracts | 14 passed, 0 failed. |
| Reliable handler/route contracts | 5 passed, 0 failed. |
| Reliable controller/transport contracts | 23 passed, 0 failed. |
| Reliable source/bundle isolation gates | 16 passed, 0 failed. |
| Reliable disposable PostgreSQL proof | 40 passed, 0 failed. |
| Scoped frontend ESLint | PASS, no findings. |
| R4A-owned trailing-whitespace scan | PASS, no findings. |
| Explicit `node --check` on all new backend modules | PASS. |

### 20.2 Regression floor

| Existing area | Result |
|---|---|
| Shared Channel Hub security authority | 14/14 passed. |
| Channel Hub authority/legacy handler Vitest | 19/19 passed. |
| R2 wall service/controller contracts | 16/16 passed. |
| R2 wall PostgreSQL proof | PASS, 22 assertions. |
| R1A presentation CAS PostgreSQL | 5/5 passed. |
| Five-table security PostgreSQL proof | 5/5 passed, 47 direct role-operation denials. |
| Backend R1B fixture/schema | 11/11 passed. |
| Backend Switchboard adapter schemas | 14/14 passed. |
| Frontend R1 fixture/send contracts | 12/12 passed. |
| Frontend R1 semantic state | 15/15 passed. |
| R3A Switchboard view model | 27/27 passed. |
| R3B runtime controller | 21/21 passed. |
| R3B runtime isolation | PASS across 14 runtime modules and 4 built assets. |
| Channel Hub account/member moderation Vitest | 56/56 passed. |
| Channel Hub moderation service | 8/8 passed. |
| Channel Hub runtime serialization | 7/7 passed. |
| Backend `npm run check:syntax` | PASS. |
| Frontend `npm run build` | PASS, 2,144 modules transformed. |

The build retained two pre-existing CSS minifier syntax warnings from prose-like text in the existing combined stylesheet and the existing large-chunk warning. R4A adds no CSS and its dormant send entrypoint is excluded from the production bundle. These are audit mismatch/debt, not R4A failures.

Repository-wide `git diff --check` remains nonzero only for pre-existing owner-owned whitespace in `docs/designSpecs.html` and `docs/parking2.md`. The R4A-owned path scan is clean. Those unrelated files were preserved rather than normalized.

R3A/R3B browser visual suites were not regenerated because R4A has no active UI or production-bundle send code; rerunning them would overwrite accepted predecessor evidence. The production build plus source/bundle gates prove the active presentation is unchanged. Visual/keyboard/focus integration belongs to R4B.

All PostgreSQL tests used disposable `/tmp` clusters. Tests importing production modules used test environment values such as `example.invalid`; no production connection was opened.

## 21. Source, bundle, boundedness, and observability gates

Proved by source test and production build:

- `SwitchboardRuntime` does not import/mount R4A send.
- The live runtime barrel does not export the send entrypoint.
- The built JavaScript bundle does not contain the reliable endpoint.
- Live send/retry/attach controls remain unavailable.
- The legacy sender remains reachable.
- Browser send adds no direct Supabase/storage call.
- Send modules use no local/session storage.
- There is no automatic retry timer, persistent outbox, second message store, or second selected-stage poller.
- Product send modules contain no `console.log/error`.
- One action has at most one active transport request.
- Browser draft/action/canonical-ID maps and text sizes are bounded.
- Receipt lookup uses the primary-key index; the target/time index supports bounded operational targeting.

Observability uses the existing logger. Allowed emitted fields are only coarse created/replayed/rejected/temporary outcome, bounded rejection category, and duration bucket. The post-commit failure log is content-free. No new telemetry backend was added.

## 22. Deviations, findings, and residual risks

### 22.1 Fixed

- Legacy optimistic send lacked durable action identity and lost-response safety: the new Switchboard protocol has a stable action UUID, atomic receipt, conflict detection, and replay.
- No canonical success receipt: strict created/replayed receipt now carries exact target and message UUID.
- Ambiguous client outcomes: explicit delivery/ambiguity state and same-key retry are implemented.
- No action/draft scope owner for R4B: bounded exact-scope controller now exists.
- Retry-After was initially display metadata during implementation; final controller stores a clock-based deadline and blocks early retry.

### 22.2 Partially fixed / YELLOW

- Reliable attachment lifecycle: safely refused, not implemented. Section 15 is blocking decision work.
- Post-commit moderation remains best-effort, matching existing behavior. A process crash after commit and before the hook can omit that hook. Replay deliberately does not rerun it to prevent duplicate effects. If guaranteed moderation dispatch becomes a requirement, a transactional outbox with idempotent consumer is needed.

### 22.3 Deferred

- R4B composer mount, presentation, keyboard, focus, phone, and visual states.
- Attachment private storage/stage/finalize/cleanup subsystem.
- Receipt retention/purge policy and future message edit/delete/purge interaction.
- R5/R6/R7 surfaces and accessibility certification.

### 22.4 Audit mismatches / unrelated debt

- Existing frontend CSS minification emits two syntax warnings; the build still succeeds.
- Existing bundle chunk-size warnings remain.
- Repository-wide whitespace checking reports only pre-existing owner-owned `designSpecs.html`/`parking2.md` lines; R4A-owned paths are clean.
- Legacy send remains optimistic and unkeyed by design; only the new protocol is reliable.

### 22.5 Severity findings

- **P0/P1:** none found in the implemented text lane.
- **P2:** attachment lifecycle absent; contained by complete refusal and YELLOW gate.
- **P3/operational:** indefinite receipt growth until a correctness-preserving retention policy exists; post-commit moderation is best-effort; pre-existing CSS/chunk warnings remain.

## 23. Exact R4B handoff

### 23.1 Imports

R4B must import from the explicit dormant entrypoint:

```js
import {
  RELIABLE_SEND_PHASE,
  createReliableSendController,
  reliableSendTransport,
} from "./runtime/send/index.js";
```

Do not add this entrypoint to the general runtime barrel until the composer integration is intentionally activated and reviewed.

### 23.2 Construction and lifecycle

- Construct exactly one controller per mounted Switchboard composer/runtime lifecycle.
- Supply `transport: reliableSendTransport`; production defaults may supply clock/UUID/AbortController, tests should inject them.
- Subscribe once and render only the returned view model.
- On every authorized selected target, call `bindScope({ accountId, verseId, roomId, channelId }, { isOnline, canWrite })`.
- `canWrite` must come from the sanitized live stage/control envelope, never role strings or frontend inference.
- Call `setOnline()` on network changes and `setWriteAvailable()` when supplied control truth changes.
- On presentation/account/Verse unmount, call `dispose()`.
- R4B may schedule a UI countdown tick and call `refreshTime()`; it may not bypass the controller's deadline or auto-send.

### 23.3 User events

- Text change → `setDraftText(value)`.
- Reply selection/clear → `setReplyTarget(uuid|null)`.
- Send button or valid Enter commit → `send()` exactly once; suppress composition/newline cases in the UI.
- Retry button → `retry()`; never construct a new action or call transport directly.
- Local cancel → `cancel()`; label it as local only, not server rollback.
- Explicit discard/start-over → `abandon()`.
- Attachment picker must remain disabled. If invoked defensively, `selectAttachments()` reports `attachment_unavailable`.

### 23.4 Canonical reconciliation event

Whenever the existing selected-stage owner publishes a message snapshot, call:

```js
controller.observeCanonicalStage({
  verseId,
  roomId,
  channelId,
  messageIds: messages.map((message) => message.id),
});
```

Do not pass message bodies/profiles into the controller. Do not append the pending overlay into `ChatBlock` history. Render the controller's one pending overlay separately; remove it when phase becomes `settled` or when scope no longer matches.

### 23.5 Required visual states

R4B must visibly distinguish:

- draft ready versus send unavailable;
- submitting / dispatch unconfirmed;
- accepted created and accepted replayed;
- sent/reconciling;
- settled (canonical message owns display);
- known not sent;
- ambiguous/unknown delivery;
- retryable versus terminal failure;
- Retry-After countdown with disabled Retry before deadline;
- known offline before dispatch versus disconnect after dispatch;
- local cancellation/abandonment;
- Attach unavailable with a truthful storage-decision explanation.

Never show “sent” before a validated receipt, and never keep a duplicate bubble after the canonical message arrives.

### 23.6 Focus and keyboard expectations

- Send/Retry must be actual buttons when their control truth is real.
- Enter-to-send must not fire while composing IME text; Shift+Enter must remain newline.
- Double Enter/click while submitting must result in one `send()` action.
- After Send, retain sensible composer focus without moving the frozen action payload.
- On terminal error, focus should expose the inline error; on Retry-After, announce remaining wait without a hot live-region loop.
- Target change must not move an old draft/pending row into the new channel.
- Phone layout must keep error/retry/offline truth reachable and not hide Attach unavailability.

R4B owns these interaction/presentation decisions but may not alter action identity, target scope, retry deadline, receipt validation, or canonical reconciliation.

### 23.7 Forbidden duplication

R4B must not:

- call Axios directly;
- generate action UUIDs in React/component code;
- maintain a second draft/action reducer parallel to the controller;
- copy pending content into the selected-stage message array;
- start another poller/realtime subscription for reconciliation;
- infer write permission from role;
- persist draft/action/outbox state;
- enable attachment selection or reuse the legacy multipart uploader;
- auto-retry/re-send on reconnect;
- treat AbortController as server rollback.

### 23.8 Tests R4B must retain and extend

Retain all R4A service, handler, PG, controller, and isolation suites. Add React/browser cases for every visual state above, exact one-event wiring, Enter/Shift+Enter/IME, double activation, focus recovery, phone layout, stage arrival before/during/after receipt, target/account/Verse/presentation changes, offline transitions, 429 countdown, malformed receipt, and legacy fallback. The source gate must be intentionally updated only when the reviewed R4B mount makes the endpoint part of the production bundle.

Attachment functional tests remain blocked until the Section 15 product decision and implementation. Do not delete the honest-unavailability assertions early.

## 24. Rollback/removal posture

Before production migration apply, rollback is code removal: unmount the additive router import, remove the R4A backend/frontend modules/tests, and remove the unapplied SQL file. Legacy behavior remains unchanged throughout.

After a future production apply, route/controller rollout remains independently reversible, but the receipt table/function should be left dormant rather than destructively dropped. Removing durable receipts can make late retries unsafe. A database rollback would require a separately reviewed retention/export plan and confirmation that no reliable action remains retry-valid; no down migration is supplied.

## 25. Gate recommendation

| R4A gate | Result |
|---|---|
| Full send/storage/schema recon | PASS |
| One reliable backend mutation chain | PASS |
| Authority before send/storage side effect | PASS |
| One UUID/frozen payload/same-key retry | PASS |
| Durable replay/conflict/concurrency/lost response | PASS |
| Atomic message+receipt and failure injection | PASS |
| Bounded validated receipt/canonical UUID | PASS |
| Existing stage is canonical; no second history/poller | PASS |
| Memory-only exact-scope draft/action | PASS |
| Scope/offline/abort/reconnect truth | PASS |
| Attachment lifecycle | **YELLOW — unavailable; decision packet supplied** |
| Migration install/upgrade/reapply/grants/RLS/zero-change | PASS in disposable PostgreSQL; not applied to production |
| Legacy compatibility | PASS |
| Controller dormant/live controls unavailable | PASS |
| Security/privacy matrix | PASS for text; attachment functional cases deferred safely |
| Relevant R1–R3/security/backend/frontend regressions | PASS |
| Lint/syntax/build/source/bundle | PASS with recorded pre-existing warnings |
| No production/deploy/flag/commit/push | PASS |
| Exact R4B handoff | PASS |

**Final recommendation: YELLOW.** Approve the durable text-send architecture and migration for director review. Then choose either:

1. authorize R4B to mount a **text-only** composer while Attach remains visibly disabled and R4A stays YELLOW; or
2. commission the attachment staging/finalization/cleanup tranche, prove its storage matrix, promote R4A to GREEN, and only then begin R4B.

Do not call R4A GREEN and do not enable Attach under the current storage topology.
