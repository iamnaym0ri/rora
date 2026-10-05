# Inbox DM identity and grouping — contract PROPOSAL for the server (8B Main acceptance §2A)

From the Android integrator (shared app code), for the coordinator to relay. A proposal, not a client
requirement: the server owns the inbox contract. Field names here are what the shared client currently
expects in `rora-frontend/src/main/inbox/inboxRows.js` (the only file that spells them); if the server
publishes different names, that one file changes. Old clients must keep working unchanged.

## 1. What happens today (traced at `afab5962`/`1941fe5e`)

| Step | Where | What it does with identity / grouping |
|---|---|---|
| Producer | `backend-logic/pushArch/dmNotificationProducer.js:25-36` | one `inbox_events` row per message per recipient seat: `event_type direct_message_received`, `actor_id = sender`, `status 'read'` ("delivery carrier, never an additional unread counter"), `message 'You have a new message.'`, `nav_target {route:'messages', threadId}`, idempotency `dm:<messageId>:<seat>`. **No `actorUsername` / `actorDisplayName` / `actorPfp`** (every other producer in `inboxService.js` writes them). |
| Group key | `roraArch/models/inboxModel.js:15-35` | `EVENT_GROUP_BUILDERS` has no `direct_message_received` entry, so `group_key` is null: nothing groups DMs. |
| Read | `inboxModel.getInboxEvents` `:164-223`, `inboxService.getInbox` `:1286-1314` | `select *` per event, cursor = `created_at` of the last row; no identity hydration from `actor_id`; blocked/blocked-by actors filtered by `actor_id`. |
| Client | `inboxEventRegistry.js:169-175`, `MainInboxItem.jsx:87-90` | `actor_display_name || actor_username || "Someone"`; no `actor_pfp`, so an initial. One row per message. |

Verdict: **server data gap** at the producer, not hydrated on read; not a client mapping defect, and not a stated
privacy decision (a DM's recipient already sees the sender's username and picture in the conversation and the
Messages list, under the messaging read rules).

Unread semantics today (keep them): DM carrier events are `read`, so they never count in the inbox badge
(`/inbox/unread-count`); DM unread lives in the conversation seat (`last_read_at`) and the Messages dock badge
(`/messages/unread-summary`). The Unread tab therefore never lists DMs today.

## 2. Proposed additive request

`GET /rora/main/inbox?filter=<all|unread|requests|content|mentions|social>&limit=<n>&cursor=<opaque>&group=conversations`

- `group=conversations` is new and optional. Without it the answer is exactly today's (old clients unaffected).
- With it, the server answers the grouped shape below and echoes `grouping`.

## 3. Proposed grouped response

```json
{
  "grouping": { "conversations": true, "version": 1 },
  "events": [ <row>, ... ],
  "hasMore": true,
  "nextCursor": "<opaque string>"
}
```

- `events` keeps its name; it now mixes ordinary event rows (today's shape, unchanged) and conversation rows.
- Order: latest activity first; ties broken by a stable key (`id`), deterministic across pages.
- **One conversation row per thread over the whole authorized result set**: the server folds every
  `direct_message_received` event of the viewer for a thread into that thread's row before paging, so a thread
  appears once in the sequence (at its latest activity), never once per page. The cursor is opaque and encodes
  the last row's `(activity_at, id)`; a row whose activity moved after page 1 was fetched may appear again on a
  later page with the same `id`, and the client keeps one copy (by `id`), re-sorted.

Conversation row:

```json
{
  "id": "conv:<threadId>",
  "row_kind": "conversation",
  "event_type": "direct_message_received",
  "bucket": "social",
  "status": "read",
  "thread_id": "<threadId>",
  "thread_kind": "dm",
  "activity_at": "2026-10-05T17:27:21.134Z",
  "created_at": "2026-10-05T17:27:21.134Z",
  "message_count": 10,
  "peer": { "user_id": 28, "username": "…", "display_name": "…", "pfp": "<projected media URL or null>", "available": true },
  "conversation": null,
  "senders": null,
  "sender_count": null,
  "nav_target": { "route": "messages", "threadId": "<threadId>" }
}
```

For a group thread: `"thread_kind": "group"`, `"peer": null`,
`"conversation": { "title": "…", "avatar": "<projected or null>", "member_count": 3 }`,
`"senders": [ {identity}, {identity} ]` (up to two distinct senders of the new messages, newest first) and
`"sender_count": <distinct senders of the new messages>`.

- `message_count`: the exact number of the viewer's unread messages in the thread (the same rule as the
  thread's `unreadCount`: after the seat's `last_read_at`). The client shows it capped as `9+` and keeps the
  exact number. `0` after the conversation was read; the row stays (latest activity), so the next message
  reuses it.
- Timestamps with an explicit zone (`Z`) (see S8).
- Identity is read at answer time from the account (not a stale snapshot), under the same rules as the Messages
  list: blocked / blocked-by threads are omitted (as today by `actor_id`); a deleted or unavailable account gives
  `"available": false` with null username, display name and picture; pictures go through the existing media
  projection (`projectMediaDeep`), never a public URL for a private object. No message body.

## 4. Filters, counts and actions

- `filter=social` and `all`: conversation rows included. `filter=unread`: conversation rows with
  `message_count > 0` included (DM unread is still not counted in `/inbox/unread-count`: the Messages dock badge
  already counts it, so nothing is counted twice). `requests | content | mentions`: no conversation rows.
- `/inbox/unread-count`: unchanged.
- `/inbox/read` and `/inbox/read-all`: unchanged; they never mark messages read (the conversation's own read
  credit, on opening it, does).
- `/inbox/dismiss`: additionally accepts `{ "groupId": "conv:<threadId>" }`, dismissing the viewer's DM carrier
  events of that thread (the conversation itself, its messages and their read state are untouched; a later
  message brings the row back). `/inbox/dismiss-batch`: additionally accepts `"groupIds": [...]` beside
  `eventIds`.
- Realtime: unchanged content-free doorbell; the client re-reads page 1 and replaces rows by `id`.
- Account change: unchanged (per-account answers; the client drops its in-memory rows).

## 5. Old-client safety

No change without `group=conversations`. Installed builds keep one row per message (with identity, if §6 is
adopted). The new param is ignored by today's server (unknown query keys are not validated on `GET /inbox`), so
the client may send it before the server ships, but it will not until the contract is published.

## 6. Smallest independent improvement (even without grouping)

Fill `actor_username`, `actor_display_name`, `actor_pfp` on DM carrier rows, either in
`dmNotificationProducer.js` at emission (like every other producer) or by hydrating `actor_id` on read. Today's
client already renders those fields; this alone replaces "Someone" with the sender's name and picture on every
installed build. It does not group rows.

## 7. Tests the client already has against this proposal

`rora-frontend/src/main/contracts/inboxRows.test.mjs` uses fixtures labelled "proposal fixtures, not the server
contract"; they change with the published contract.
