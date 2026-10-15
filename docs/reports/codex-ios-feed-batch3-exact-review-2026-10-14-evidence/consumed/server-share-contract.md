# Feed Batch 3 — internal share contract

Status: **implementation/proposal, not deployed or independently cleared**. Parent publication pins the executable source. The additive SQL dependency in `proposed-share-contract.sql` is explicitly UNAPPLIED and needs new exact-source authorization. Existing installed R11 and deployed S3 remain unchanged. No client should declare this contract available until the dependency receipt exists.

## Android injection

Implement Joined Verse post/work recipients against `GET /rora/main/feed/share/recipients?q=<username>&limit=20&cursor=<opaque>`. Authentication is the current existing session. Do not send another account ID. `q` is trimmed, leading `@` removed and case-folded; substring matching applies to the **entire eligible set**, before the bound. `%` and `_` are literal characters. Empty query is valid. Limit defaults to 20, maximum 50. Response:

```json
{
  "friends": [{"userId": 9, "username": "friend", "displayName": "friend", "profilePicture": null, "shareCount": 4}],
  "hasMore": true,
  "nextCursor": "opaque",
  "query": "",
  "order": "share_count_desc_username_id",
  "asOf": "2026-10-14T23:00:00.000Z"
}
```

`userId` is the canonical Main recipient account; `username` is the search/display field. This minimal endpoint intentionally supplies no profile image/name beyond username and therefore introduces no new private profile projection. Keep the existing absent-image rendering. New source does not claim that every friend can receive every work: the POST checks the exact content's current recipient access.

Empty query sorts confirmed surviving direct-share message count descending, lowercase username ascending, ID ascending. Search sorts lowercase username/ID. Count derives from committed `main_messages` whose `meta.type` is `shared_content`, in direct threads, sent by this account to that friend. It excludes ordinary text, other senders, groups, failed/cancelled/uncommitted operations, held media and withheld/pending-review messages. The delivery predicate reuses existing unread SQL: visible_at is present, or no media_admissions row exists for main_dm_message/the message ID. A held DB-default admission without JSON metadata is excluded; a historical visible_at-null row without admission still counts. A replay is one message and contributes one. No new share store or local guessed ranking is introduced. Deleting a historical message removes it from this surviving-message count; this is not an immutable lifetime tally.

Cursor is bound to account, normalized query and a 15-minute `asOf` anchor. Send/delivery timestamps after the anchor are excluded. This is an ordering anchor, not a database snapshot spanning requests; an already-in-flight commit can still become visible between pages. Relationship, username and deletion changes can still move/remove rows. Deduplicate IDs across pages and restart on query/session change; do not imply an approximate total or fetch all pages preemptively. `hasMore`/`nextCursor` are authoritative continuation. A stale/foreign/malformed cursor gets 400 `invalid_share_recipient_cursor`; query/limit validation has corresponding `invalid_share_recipient_*` codes. Missing RPC/dependency gets 503 `share_recipients_unavailable` and `Retry-After: 3`, never an empty list or capped fallback.

Share body remains the existing strict schema. For Joined Verse content, use canonical `content.contentId`/native work `id` (the numeric `rora_posts` identity), **not** a recipe label, title, slug, persona or resource UUID:

```http
POST /rora/main/feed/share
Idempotency-Key: <durably retained operation UUID>
Content-Type: application/json

{"friendId":9,"contentId":"100","contentType":"verse_post"}
```

Existing optional `contentPreview`, `navTarget` and `enterVerseUrl` fields remain accepted. Prefer the minimal body above. All retries must reuse the exact originally submitted body, not newly computed preview text. Server canonical post/Verse/recipe coordinates override client route hints. Reader and Showcase use `/verse/<slug>/<native surface>?work=<id>`; other supported native posts use `focusPostId`. Current source and every recipient must pass the existing native post/Verse read rules. Current friendship, blocks and account/settings restrictions are checked again at send/commit. `threadId` is refused with 400 `share_friend_required` for a resolved Joined Verse post/work; unrelated Main/group/invite/forward consumers retain their own contracts.

Confirmed response is 200 `{shared:true, committed:true, messageId, threadId, deliveredToUserId, operationId}`. A chooser opening, request start, cancelled local attempt or response without this commitment is not “Sent.” Durable operation kind is the **existing `main_message`**, not a new share kind. Recovery uses `GET /rora/main/actions/main_message/:operationId`: existing `{state:'committed', committed:true, result:{threadId,payload:{id,...}}}`; reconcile `payload.id` with initial `messageId`.

After uncertain transport/503 `outcome_unknown`, check committed status first and retain pending state/body/key. Only the same operation and exact original payload may be retried; neither uncertainty, access loss, expiry nor status failure permits a new-ID or unkeyed resend. Existing 409 `idempotency_conflict`, 410 `operation_expired`, 410 `{code:'operation_committed_unavailable',committed:true}`, 404 `operation_not_found`/`operation_cancelled` and 503 `operation_status_unavailable` retain their meanings. A committed unavailable result acknowledges the action without disclosing withheld content. Stopping local attempts does not recall a committed message; the existing cancellation endpoint may report committed instead of cancelled.

One committed share produces one canonical message/receipt. Insert replay skips the service's share counter, moderation invocation and unread fanout. This is duplicate prevention, **not a claim that best-effort post-commit side effects are guaranteed after process failure**. Existing durable message notification jobs remain the message delivery authority. Verse post activity is not copied into a generic Main inbox event; Verse-native notification delivery/Overview remain separately tracked.

Message history, thread previews, forwarding and operation recovery must reuse current post visibility, not old embedded Verse bodies/media. New Verse shares persist only canonical post/Verse/recipe/route references and a generic message body: no copied native body, media, author profile, client preview or private recipe metadata. Newly refreshed native previews are built from current authorized records. The actual realtime emitter uses a content-free thread-change doorbell, so normal delivery performs that authorized read. Existing SharedPostCard has a generic message-body fallback and canonical navigation; a raw reference fallback defaults absent counters to zero, which Android should keep explicit if it adds a pending-preview presentation. Removed membership, blocks, content deletion/moderation and missing native destination redact the copied preview while preserving the message/committed fact. Existing forwarding attribution survives through the allowlist `forwarded` and `forwardedFrom.messageId/threadId/senderUserId`; arbitrary historical metadata, attachments and private preview fields do not.

## SQL dependency and disposition

Proposal adds only `feed_share_recipients_v1(bigint,text,integer,timestamptz,bigint,text,bigint)`, `guard_feed_share_friend_v1()` and its `guard_feed_share_friend` BEFORE INSERT trigger on `main_messages`. No new persistent table, row rewrite or existing RPC replacement. Read RPC is `SECURITY INVOKER`, executable only by `service_role`; API supplies the authenticated account. Guard is narrowly scoped to the server-minted `meta.feedShare.recipientUserId` on direct `shared_content`, `SECURITY DEFINER` with fixed search path and no caller execute grant.

The guard locks both current friendship rows using `FOR KEY SHARE`. Existing `remove_friend` deletes both within its transaction. Send first: removal waits until send commit. Removal first: insert sees missing rows after the conflicting lock resolves and refuses. Opposite row ordering can cause a PostgreSQL deadlock abort, safely retryable under the same operation; it cannot grant permission. The marker must match the actual direct-thread peer. It is stripped from client message metadata, response projection and forwarding; it is not a new client authority. Unmarked historical messages and independent forwarding retain their contracts. Existing operation/tombstone, block, media, account and notification triggers remain installed. Existing table ACL/RLS and data are untouched. Returned rows are bounded; the API uses the existing bounded Supabase HTTP transport. A function-local `statement_timeout` would not reliably bound the already-running outer statement and is not claimed or added. Read-only production catalog at execution showed PostgreSQL17.6 and authenticator statement_timeout=8s / lock_timeout=8s, with no service_role override and SELECT on all nine referenced tables. Those settings are catalog evidence; actual new RPC runtime behavior still needs verification after authorized application. The DDL proposal uses transaction-local lock_timeout5s and statement_timeout30s. No persistent environment or role configuration change is proposed.

Deployment must apply the reviewed exact SQL transaction and verify catalog/runtime grants, then deploy only the reviewed API source. Missing SQL fails the new picker closed. Restore the verified prior API on failed rollout; retaining these additive functions/guard preserves all data; the prior API does not emit the new marker and therefore retains its previous service boundary. If the guard itself must be removed, that is a separately approved explicit trigger/function rollback after reverting the dependent API. No SQL has been applied by this work.

## Evidence and limits

Focused service, recipient parsing and projection fixtures are isolated. Disposable PostgreSQL exercises the exact proposal, runtime role, query beyond 500 friends, wildcard literals, successful-message ranking, account/block/preference filtering, row-lock ordering, operation replay/cancellation and unrelated plain/group messages. Final source publication records exact results. No live messages/share submissions, production fault injection, device DNS changes or private credentials are used. Physical native destination/image rendering remains platform-owned; missing eligible live recipe fixtures must remain explicit.
