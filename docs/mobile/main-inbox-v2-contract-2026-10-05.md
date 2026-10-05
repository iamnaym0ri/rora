# Authenticated Main inbox v2 — implementation contract

Owner: server; shared app implementation: Android. Additive to the existing
`/rora/main/inbox` routes. OS push payloads, r5, preferences and original event
records retain their contracts. This document describes the scoped server change;
deployment and phone acceptance are separate receipts.

`GET /rora/main/inbox/v2?filter=all&limit=50&cursor=<opaque>` returns:

```json
{
  "version": 2,
  "account": 30,
  "events": [{
    "id": "dm:12", "itemKind": "conversation", "event_type": "direct_message_received",
    "status": "unread", "bucket": "social", "source_domain": "main",
    "created_at": "2026-10-05T18:00:00.123456+00:00",
    "nav_target": {"route": "messages", "threadId": "12"},
    "conversation": {"id": "12", "kind": "dm", "title": "@visible_peer", "avatar": null},
    "actor_id": 28, "actor_username": "visible_peer", "actor_display_name": "Visible Peer", "actor_pfp": null,
    "unreadCount": 10, "countLabel": "9+", "acknowledged": false,
    "message": "@visible_peer · 9+ new messages",
    "senderSummary": {"senders": [], "senderCount": 1},
    "body_preview": null
  }],
  "counts": {"activity": 2, "messages": 10, "count": 12},
  "hasMore": false, "nextCursor": null, "snapshotToken": "<opaque>"
}
```

- Stable identities are `dm:<threadId>` and `event:<eventId>`. Non-DM rows also
  retain numeric `eventId` for the existing actionable request endpoint. Requests
  remain separate; no client-side grouping of this response is needed.
- Direct rows name the peer; group rows name the conversation and return an
  authorized sender summary. A two-sender group stays one row. No message bodies,
  peer read positions, storage URLs or raw media object keys are added. `avatar`
  and `actor_pfp` are authorized protected-gateway references or null; use the
  shared protected image loader and normal unavailable/default fallback.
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
- Every response names `account`; discard late responses from a prior account or
  obsolete request generation. Realtime remains a content-free invalidation:
  refetch current rows/counts on inbox/message changes and foreground/reconnect.

Explicit actions, all authenticated and using the opaque token from a recent
list response:

| Route | Body | Effect |
|---|---|---|
| `POST /inbox/v2/ack` | `{snapshotToken,itemIds:[...]}` | Acknowledge observed inbox activity only. Never changes DM read position. |
| `POST /inbox/v2/read` | `{snapshotToken,itemIds:[...]}` | Explicit user Mark read. Marks selected non-DM unread events read and selected DM conversations through their observed message watermark. |
| `POST /inbox/v2/read-all` | `{snapshotToken}` | Explicit user Mark all read for all authorized items in the response snapshot, including items beyond the displayed page. Actionable requests remain actionable. |
| `POST /inbox/v2/dismiss` | `{snapshotToken,itemIds:[...]}` | Dismiss observed underlying events without deleting them or reading DM messages. Later activity reuses the same conversation id. |

Responses return `{version:2,account,updated:true}`; refetch rows/counts rather
than decrementing by grouped-row count. Tokens expire after 15 minutes (409,
refresh); selected ids outside the token/account are refused. Retry cannot move
a read position backwards or acknowledge/dismiss newer events. New messages after
the captured read watermark remain unread. Merely loading/opening the inbox never
acknowledges or reads anything. Tapping a row may acknowledge it and navigate;
the conversation view's existing read-credit flow is separate. Existing legacy
`/inbox/read` and `/inbox/read-all` retain their event-only meaning.
