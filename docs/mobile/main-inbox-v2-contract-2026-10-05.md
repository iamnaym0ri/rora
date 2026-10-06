# Authenticated Main inbox v2 — implementation contract

Owner: server; shared app implementation: Android. Additive to the existing
`/rora/main/inbox` routes. OS push payloads, r5, preferences and original event
records retain their contracts. This document describes the scoped server change;
deployment and phone acceptance are separate receipts.

Contract clarification r2 (5 October 2026): route and recovery details below
describe existing S-next behavior; no server, schema or push change is required.
All routes in this document use the `/rora/main` base and the existing
authenticated session. V2 handler responses use `Cache-Control: private, no-store`.

`GET /rora/main/inbox/v2?filter=all&limit=50&cursor=<opaque>` returns:

```json
{
  "version": 2,
  "account": 30,
  "events": [{
    "id": "dm:12", "itemKind": "conversation", "event_type": "direct_message_received", "activityId": "2345",
    "status": "unread", "bucket": "social", "source_domain": "main",
    "created_at": "2026-10-05T18:00:00.123456+00:00",
    "nav_target": {"route": "messages", "threadId": "12"},
    "conversation": {"id": "12", "kind": "dm", "title": "@visible_peer", "avatar": null},
    "actor_id": 28, "actor_username": "visible_peer", "actor_display_name": "Visible Peer", "actor_pfp": null,
    "unreadCount": 10, "countLabel": "9+", "acknowledged": false,
    "message": "@visible_peer · 9+ new messages",
    "identityState": "available",
    "senderSummary": {"senders": [{"id": 28, "username": "visible_peer", "name": "Visible Peer", "avatar": null, "state": "available"}], "senderCount": 1},
    "body_preview": null
  }],
  "counts": {"activity": 0, "messages": 10, "count": 10},
  "hasMore": false, "nextCursor": null, "snapshotToken": "<opaque>"
}
```

- Stable identities are `dm:<threadId>` and `event:<eventId>`. Non-DM rows also
  retain numeric `eventId` for the existing actionable request endpoint. Requests
  remain separate; no client-side grouping of this response is needed.
  `activityId` is also returned as a string sort key; it is not an action ID.
  Non-DM rows preserve the existing event fields, with current identity fields
  replacing historical actor copy. For Accept/Decline and other request actions,
  keep using `POST /rora/main/inbox/action` with numeric `eventId` and the existing
  `action` value; do not send `event:<id>` to that legacy endpoint.
  A historically pending friend request whose actor is currently unavailable or
  whose exact sender/recipient request is no longer pending has presentation
  `status: "unavailable"`, `actionAvailability: "unavailable"`, empty actions and
  navigation, and “This friend request is currently unavailable.” It stays in
  All/Requests, but not Unread or `counts.activity`. The stored event/request is
  unchanged; if current authority becomes valid again it returns as actionable.
  Clients must not infer accept/reject availability from event type alone.
  A stale `POST /inbox/action` is rechecked and returns 409 with
  `code: "friend_request_unavailable"` and the same message, before any write.
  This additive presentation does not change the legacy list/count routes.
- Direct rows name the peer; group rows name the conversation and return an
  authorized sender summary. A two-sender group stays one row. No message bodies,
  peer read positions, storage URLs or raw media object keys are added. `avatar`
  and `actor_pfp` are authorized protected-gateway references or null; use the
  shared protected image loader and normal unavailable/default fallback.
  `senderSummary.senders` contains at most three `{id,username,name,avatar,state}`
  identities; `senderCount` is the full authorized distinct-sender count.
  Group `actor_id`/`actor_username` are null; use `conversation.title` and the
  sender summary rather than treating the group as one person. `identityState`
  is `available`, `unavailable`, or (for attributed non-DM system events) `system`.
- `unreadCount` is the exact current conversation unread-message count, never
  event count. `countLabel` is `0` through `9`, then `9+`. `status` is unread iff
  that count is positive. `acknowledged` independently records inbox acknowledgment.
  The canonical Messages count retains existing eligibility semantics and can
  include unavailable messages. Sender summaries count and identify only current
  authorized visible senders, so they need not explain every counted message.
- `counts.activity` counts authorized non-DM unread/actionable events;
  `counts.messages` counts unread messages in authorized displayed conversations;
  `counts.count` is their sum. It is not a row count. Do not add it to the Messages
  badge or push badge: those already include conversation messages. OS badge
  reconciliation remains `/push/badge`, and its legacy inbox component excludes
  DM carriers.
  Counts cover the whole authorized snapshot, independently of `filter`, `bucket`,
  `limit` and the displayed page. A cursor retains its observed conversations;
  reset/refetch to include newly arriving conversations. Dismissing every carrier
  removes that conversation from this inbox count without reading its messages;
  Messages and OS counts can therefore differ from the inbox count.
- Filters keep existing order: all, unread, requests, content, mentions, social.
  `bucket` additionally narrows a category. Grouping and authorization cover the
  full result before filtering/pagination. Ordering is activity timestamp then
  event id, descending. The cursor pins the exact observed event-id set, is account/filter
  bound, and preserves timestamp precision. Changed filter/account, invalid or
  expired cursor returns 400/409; reset with no cursor. New activity is obtained
  by reset/refetch, which reorders the same stable row id. Current authorization
  and read counts are rechecked even while walking a snapshot.
  Signed tokens delta-encode and compress the observed set, so lower sequence IDs
  that commit late cannot enter old pages or old acknowledgment/dismiss actions.
  Already returned row IDs stay excluded even if deletion changes their sort key.
  `limit` defaults to 50 and is bounded to 1–100. Both `filter` and `bucket`
  default to `all`; accepted buckets are all, requests, content, mentions, social.
- Every response names `account`; discard late responses from a prior account or
  obsolete request generation. Realtime remains a content-free invalidation:
  refetch current rows/counts on inbox/message changes and foreground/reconnect.

`GET /rora/main/inbox/v2/unread-count` returns a flat count response, with no
snapshot token. This route takes no filter or cursor and never acknowledges or
reads messages:

```json
{"version":2,"account":30,"activity":0,"messages":10,"count":10}
```

Explicit actions, all authenticated and using the opaque token from a recent
list response:

| Route | Body | Effect |
|---|---|---|
| `POST /rora/main/inbox/v2/ack` | `{snapshotToken,itemIds:[...]}` | Acknowledge observed inbox activity only; non-DM unread events become read. Never changes DM read position. |
| `POST /rora/main/inbox/v2/read` | `{snapshotToken,itemIds:[...]}` | Explicit user Mark read. Marks selected non-DM unread events read and selected DM conversations through their observed message watermark. |
| `POST /rora/main/inbox/v2/read-all` | `{snapshotToken}` | Explicit user Mark all read for all authorized items in the response snapshot, across all filters and including items beyond the displayed page. Actionable requests remain actionable. |
| `POST /rora/main/inbox/v2/dismiss` | `{snapshotToken,itemIds:[...]}` | Dismiss observed underlying events without deleting them or reading DM messages. Later activity reuses the same conversation id. |

For selected actions, `itemIds` is a nonempty array of stable string IDs, e.g.
`["dm:12","event:456"]`. Duplicate IDs are harmless. The snapshot token is account
bound and covers the whole authorized inbox, **not just the active filter**;
only pagination cursors are filter/bucket bound. Use selected IDs for an action
limited to visible/selected rows. Never label the global `read-all` operation as
reading only the active section. Acknowledgment also sets non-DM `read_at`, while
actionable request status remains actionable. A dismissed event remains stored.

Responses return `{version:2,account,updated:true}`; refetch rows/counts rather
than decrementing by grouped-row count. Tokens expire after 15 minutes (409,
refresh); selected ids outside the token/account are refused. Retry cannot move
a read position backwards or acknowledge/dismiss newer events. New messages after
the captured read watermark remain unread. Merely loading/opening the inbox never
acknowledges or reads anything. Tapping a row may acknowledge it and navigate;
the conversation view's existing read-credit flow is separate. Existing legacy
`/inbox/read` and `/inbox/read-all` retain their event-only meaning.

Expected v2 validation failures have JSON body `{"code":"<code>"}`:

| Status | Code | Meaning and client response |
|---|---|---|
| 400 | `invalid_inbox_filter` | Unsupported filter/bucket; correct the query. |
| 400 | `invalid_inbox_token` | Missing, malformed, forged, wrong-account or wrong-kind token; discard that state. |
| 400 | `inbox_cursor_filter_changed` | Cursor used with a different filter/bucket; refetch without it. |
| 400 | `invalid_inbox_items` | Missing/empty selected IDs, non-string IDs, or an ID outside the token; do not broaden selection. |
| 409 | `inbox_snapshot_expired` | Cursor/action token is at least 15 minutes old; refresh the list. |
| 500/503 | `inbox_temporarily_unavailable` | Backend failure/signing unavailable; preserve intent and offer retry. |
| 503 | `inbox_snapshot_too_large` | Snapshot cannot be represented within token limits; do not replace it with unbounded client actions. |

Existing authentication/legal gates and action rate limits remain in force.
The shared inbox action limiter can return 429 with
`{"error":"Too many requests"}` rather than a v2 `code` field.
After a transport failure, retrying the **same** still-valid token and selected
IDs preserves the original boundary. After expiry, fetch current state and retain
the intended selection for a renewed explicit user action. Do not automatically
resubmit an action with a fresh token: even the same `dm:<id>` can now cover newer
messages/carriers, and a fresh `read-all` token can cover new rows. Loading that
refreshed state is safe and has no read/ack effect. On account switch, discard
rows, counts, cursors, tokens and pending selections together; reject late results
from the previous account/request generation.
