# Rora Main Inbox Foundation Report

**Date:** 2026-03-04
**Scope:** Full backend + data-model sweep of legacy Activity → Inbox
**Pass type:** Foundation pass (backend-only, frontend handoff for Codex)

---

## 1. Executive Summary

### What currently exists

The legacy "Activity" system in Rora Main is a **friend-request-only notification pipeline** built on top of a `notifications` table in Supabase. It consists of:

- **Backend:** `socialService.js` + `socialModel.js` handle notification creation, retrieval, and friend request status transitions
- **Database:** A single `notifications` table (11 columns) with a `create_notification` RPC function and a `remove_friend` RPC function
- **Frontend:** `Activity.jsx` — a standalone page (not overlay) that lists friend request notifications, with accept/reject/remove actions
- **Routes:** 8 endpoints under `/rora/main/` for social operations + a legacy mirror under `/shell/`

### What works

- Friend request send → accept → reject lifecycle is **fully functional**
- Friend request cancellation works
- Friend removal with notification creation works
- Bidirectional friendship insertion works
- `seen` column exists on `notifications` table (boolean, default false) but is **never read or written by any backend code**
- Frontend polls every 60s and displays friend request notifications

### What does not work / is missing

- **No like notifications** — `togglePostLike` stores the like but never creates a notification
- **No comment/reply notifications** — `createPostInteraction` stores the comment but never creates a notification
- **No read/unread tracking** — the `seen` column is unused; all notifications appear as unread
- **No event type taxonomy** — only two types exist: `friend_request` and `notify`
- **No notification deletion or archival** — notifications accumulate forever
- **No deep-link navigation metadata** — hardcoded `/friendsList` and `/viewProfile` links
- **No distinction between posts and tweets** in the notification system
- **No idempotency** — duplicate friend requests can create duplicate notification rows

### Can current backend support Inbox goals?

**No.** The legacy system was built narrowly for friend requests and cannot support the Inbox direction without significant structural changes. The `notifications` table lacks event typing, status lifecycle, action metadata, navigation payloads, and actor snapshots needed for a robust inbox.

### Overall health

The legacy activity system is **stable but architecturally limited**. It works reliably for its narrow purpose (friend requests) but was never designed for general-purpose notifications.

---

## 2. Current-State Audit

### Files

| File | Purpose | Lines |
|------|---------|-------|
| `roraArch/services/socialService.js` | Friend request + notification handlers | 262 |
| `roraArch/models/socialModel.js` | DB operations for notifications + friends | 121 |
| `roraArch/services/feedService.js` | Post/comment/like handlers (no notification emission) | 230 |
| `roraArch/models/feedModel.js` | Delegates to sharedModels | 22 |
| `shared/sharedModels.js` | Supabase RPC wrappers for feed | 173 |
| `roraShell/shellService.js` | Legacy duplicate of socialService | 579 |
| `roraShell/shellModel.js` | Legacy duplicate of socialModel | 233 |
| `rora-frontend/src/pages/Activity.jsx` | Frontend Activity page | 243 |
| `rora-frontend/src/main/MainShell.jsx` | Mail badge count (lines 94-117) | — |

### Routes

**Active (`/rora/main`):**

| Method | Path | Handler | Purpose |
|--------|------|---------|---------|
| POST | `/notifications` | `social.notifications` | Send friend request |
| GET | `/newNotifications` | `social.newNotification` | Fetch all notifications |
| GET | `/previousFrndReq` | `social.previousFriendRqst` | Check duplicate/existing requests |
| POST | `/updateTag` | `social.updateReqTag` | Accept/reject friend request |
| POST | `/friendsList` | `social.newFriend` | Add friend + create acceptance notification |
| GET | `/friends` | `social.friends` | Get friends list |
| POST | `/remove` | `social.removeFr` | Remove friend |
| POST | `/friend-request/cancel` | `social.cancelFriendRequest` | Cancel outgoing request |

**Legacy (`/shell`) — dead code, no frontend consumers**

### Tables

**`notifications` table schema:**

| Column | Type | Nullable | Default | Used? |
|--------|------|----------|---------|-------|
| `id` | integer | NO | auto-increment | Yes |
| `user_id` | integer | NO | — | Yes (receiver) |
| `sender_id` | integer | YES | — | Yes (actor) |
| `type` | varchar | YES | — | Yes ("friend_request" or "notify") |
| `message` | text | YES | — | Yes |
| `link` | text | YES | — | Yes (hardcoded paths) |
| `seen` | boolean | YES | false | **NEVER** |
| `created_at` | timestamp | YES | CURRENT_TIMESTAMP | Yes |
| `pfp` | text | YES | — | Yes (sender pfp) |
| `senders_notification` | boolean | YES | false | Yes (outgoing mirror flag) |
| `friend_status` | varchar | YES | — | Yes ("accepted"/"rejected"/"removed") |

**Supporting tables:**
- `friends` — bidirectional friendship rows (`user_id`, `friend_id`)
- `rora_posts` — posts/tweets with `post_type` ("post" | "tweet"), `user_id` (author)
- `rora_post_likes` — like records (`post_id`, `user_id`)
- `rora_comments` — comments with `parent_comment_id` for nesting

### Event Sources

Currently, notifications are only generated in:
1. `socialService.handleNotificationInsert()` — friend request send (creates 2 rows: receiver + sender mirror)
2. `socialService.newFriend()` — acceptance (creates 1 "notify" row for original sender)
3. `remove_friend` RPC — friend removal (creates 1 "notify" row)

**Not generating notifications:**
- `feedService.togglePostLike()` — no notification
- `feedService.createPostInteraction()` — no notification

### Naming Inconsistencies

- "Activity" (frontend page title, CSS classes) vs "notifications" (table, backend functions)
- `reciver` (typo used throughout backend) vs `receiver` (correct spelling)
- `sType` / `nType` — cryptic abbreviations
- `updateTag` — misleading name for accept/reject action
- `friendsList` route — misleading, actually means "add friend"
- `newNotification` route — misleading, actually means "get notifications"
- `handleNotificationInsert` — overly generic

### Logic Flow (Friend Request)

```
Frontend: sendFriendRequest() → POST /notifications
  → socialService.notifications()
    → handleNotificationInsert()
      → identityModel.findUserByIdentifier(receiver)
      → socialModel.notification() → create_notification RPC
        → INSERT 2 rows: receiver notification + sender mirror

Frontend: add() → POST /friendsList + POST /updateTag
  → socialService.newFriend()
    → socialModel.friends() x2 (bidirectional insert)
    → handleNotificationInsert() (acceptance notification)
  → socialService.updateReqTag()
    → socialModel.updateTag() (set friend_status = "accepted")
```

---

## 3. Capability Assessment

| Inbox Behavior | Status | Notes |
|----------------|--------|-------|
| Friend request notifications | **Supported** | Works end-to-end, creates notifications for both sender and receiver |
| Accept/reject friend request actions | **Partially supported** | Works via separate `updateTag` + `friendsList` calls, but no inline action model in notification payload |
| Like notifications for posts | **Not supported** | `togglePostLike` stores like but never creates a notification → **NOW WIRED** via `inboxService.emitPostLiked()` |
| Like notifications for tweets | **Not supported** | Same as above, `post_type` distinction exists in DB but never used for notifications → **NOW WIRED** |
| Reply notifications for tweets | **Not supported** | `createPostInteraction` stores comment but never creates a notification → **NOW WIRED** via `inboxService.emitCommentCreated()` |
| Comment notifications for posts | **Not supported** | Same as above → **NOW WIRED** |
| Read/unread handling | **Not supported** | `seen` column exists but is never read or written → **NOW SUPPORTED** via `inbox_events.status` lifecycle |
| Future deep-link support | **Not supported** | Links hardcoded as `/friendsList` and `/viewProfile` → **NOW SUPPORTED** via `inbox_events.nav_target` JSONB |

---

## 4. Legacy Debt and Cleanup Findings

### Dead Code

1. **`roraShell/shellService.js`** (579 lines) — Complete duplicate of `socialService`, no frontend consumers since migration to `/rora/main`
2. **`roraShell/shellModel.js`** (233 lines) — Complete duplicate of `socialModel`
3. **`notifications.seen` column** — Boolean field that has never been read or written by any code path
4. **`notifications.senders_notification` pattern** — Creates mirror notifications for the sender that clutter the sender's notification list; this dual-insert pattern is unusual and adds complexity

### Outdated Patterns

1. **String-based receiver lookup** — `notification.reciver` can be a username string OR a user ID, handled via runtime type checking. This ambiguity is fragile.
2. **Frontend-driven friendship creation** — The frontend calls `POST /friendsList` and `POST /updateTag` as separate sequential calls. If either fails, the system can enter an inconsistent state (friend added but notification not updated, or vice versa).
3. **RPC-based notification creation** — The `create_notification` RPC has 9 parameters and handles two completely different code paths (friend_request vs notify). This should be split.
4. **60-second polling** — The frontend re-renders every 60 seconds by spreading the existing array (`setNotification((prev) => [...prev])`), which doesn't actually fetch new data — it just triggers a re-render.

### Confusing Naming

| Current Name | Problem | Suggested Name |
|-------------|---------|----------------|
| `Activity.jsx` | Feature is being renamed to Inbox | `Inbox.jsx` (or `InboxOverlay.jsx`) |
| `notifications` (table) | Too generic, conflicts with Inbox | Keep as legacy compat, new table is `inbox_events` |
| `newNotification` (route) | Actually means "get all notifications" | `GET /inbox` |
| `updateTag` (route) | Actually means "accept/reject friend request" | `POST /inbox/action` |
| `friendsList` (route) | Actually means "add friend after accepting" | Keep for compat, Inbox uses `POST /inbox/action` |
| `reciver` | Typo | `receiver` (in new code only, don't rename old code) |
| `handleNotificationInsert` | Overly generic | Keep for legacy compat |

### Brittle Assumptions

1. **Username extraction from message string** — The frontend extracts usernames by splitting the message string: `n.message.split(" ")[0].slice(1)`. If the message format ever changes, this breaks.
2. **Single notification per friend request** — The `updateTag` function uses `.single()` which will throw if there are duplicate friend request notifications between two users.
3. **No idempotency** — Nothing prevents duplicate friend request notifications if the frontend double-submits.
4. **Hardcoded link paths** — Notification links are `/friendsList` and `/viewProfile`, which are frontend routes baked into backend logic.

### Growth Blockers

1. **No event type taxonomy** — Only "friend_request" and "notify" types exist. Adding new notification types requires modifying `handleNotificationInsert` with more conditionals.
2. **No action model** — Accept/reject are handled by external endpoints, not as actions on the notification itself.
3. **No status lifecycle** — Only `friend_status` exists (accepted/rejected/removed), no general-purpose read/unread/dismissed/archived states.
4. **No navigation metadata** — No structured way to tell the frontend where to navigate when a notification is clicked.

---

## 5. Recommended Inbox Foundation

### New `inbox_events` Table (CREATED)

```sql
CREATE TABLE inbox_events (
  id              BIGSERIAL PRIMARY KEY,
  user_id         INTEGER NOT NULL,
  actor_id        INTEGER,
  event_type      TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'unread',
  message         TEXT,
  resolved_message TEXT,
  target_type     TEXT,
  target_id       TEXT,
  parent_type     TEXT,
  parent_id       TEXT,
  nav_target      JSONB DEFAULT '{}',
  actor_username  TEXT,
  actor_pfp       TEXT,
  actor_display_name TEXT,
  action_payload  JSONB DEFAULT '{}',
  idempotency_key TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  read_at         TIMESTAMPTZ,
  resolved_at     TIMESTAMPTZ,

  CONSTRAINT inbox_events_valid_status CHECK (
    status IN ('unread','read','actionable','resolved','dismissed','archived')
  ),
  CONSTRAINT inbox_events_valid_event_type CHECK (
    event_type IN (
      'friend_request_received','friend_request_accepted','friend_request_rejected',
      'post_liked','tweet_liked','post_commented','tweet_replied'
    )
  )
);
```

### Event Type Taxonomy

| Event Type | Trigger | Status on Create | Actionable? |
|-----------|---------|-----------------|-------------|
| `friend_request_received` | User sends friend request | `actionable` | Yes (accept/reject) |
| `friend_request_accepted` | Friend request accepted | `unread` | No |
| `friend_request_rejected` | Friend request rejected | — | — (only resolves the receiver's event, no notification to sender) |
| `post_liked` | Post liked by another user | `unread` | No |
| `tweet_liked` | Tweet liked by another user | `unread` | No |
| `post_commented` | Comment on user's post | `unread` | No |
| `tweet_replied` | Reply to user's tweet | `unread` | No |

### Status Transition Model

```
                     ┌──────────┐
         create ───→ │  unread  │ ───→ read (user views it)
                     └──────────┘       │
                          │             └──→ dismissed
                          │             └──→ archived
                          │
         create ───→ ┌────────────┐
                     │ actionable │ ───→ resolved (action taken)
                     └────────────┘       │
                          │               └──→ dismissed
                          └──→ dismissed
```

### Idempotency / Dedupe Strategy

Each event gets an `idempotency_key` that is unique per event type + actor + target:
- Friend request: `fr_recv_{senderId}_{receiverId}`
- Friend accepted: `fr_accept_{accepterId}_{senderId}`
- Like: `like_{likerId}_{postId}`
- Comment: `comment_{commenterId}_{postId}_{commentId}`

Before inserting, the model checks if a row with that key already exists. If so, it returns the existing row instead of creating a duplicate.

For likes specifically: when a user unlikes a post, the existing like notification is dismissed (status → `dismissed`).

### Naming Recommendations

| Layer | Old Name | New Name | Status |
|-------|----------|----------|--------|
| Table | `notifications` | `inbox_events` | **CREATED** (old table preserved) |
| Model | `socialModel.js` (notification functions) | `inboxModel.js` | **CREATED** |
| Service | `socialService.js` (notification functions) | `inboxService.js` | **CREATED** |
| Routes | `/newNotifications`, `/updateTag` | `/inbox`, `/inbox/action` | **CREATED** |
| Frontend page | `Activity.jsx` | Future `InboxOverlay.jsx` | Pending (Codex) |

### Migration Strategy: Activity → Inbox

**Phase approach (not big-bang):**

1. **New system runs in parallel** — `inbox_events` table and routes are live. Both old `notifications` and new `inbox_events` are populated simultaneously.
2. **Old endpoints preserved** — `/notifications`, `/newNotifications`, `/updateTag` etc. continue to work. `Activity.jsx` continues working unchanged.
3. **Frontend migration** — Codex builds new `InboxOverlay.jsx` consuming `/inbox` endpoints. Once verified, old Activity.jsx and legacy endpoints can be deprecated.
4. **Final cleanup** — After frontend is fully migrated, remove legacy `notifications`-based code paths and the dual-write to old table.

---

## 6. API/Contract Recommendations

### New Inbox Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/rora/main/inbox` | List inbox events |
| GET | `/rora/main/inbox/unread-count` | Get unread + actionable count |
| POST | `/rora/main/inbox/read` | Mark single event as read |
| POST | `/rora/main/inbox/read-all` | Mark all unread events as read |
| POST | `/rora/main/inbox/dismiss` | Dismiss (hide) an event |
| POST | `/rora/main/inbox/action` | Execute action on actionable event |

### GET /rora/main/inbox

**Query params:** `?limit=50&offset=0&filter=all|unread`

**Response:**
```json
{
  "events": [
    {
      "id": 1,
      "user_id": 2,
      "actor_id": 1,
      "event_type": "friend_request_received",
      "status": "actionable",
      "message": "@alice sent you a friend request.",
      "resolved_message": null,
      "target_type": "user",
      "target_id": "1",
      "parent_type": null,
      "parent_id": null,
      "nav_target": { "route": "profile", "userId": 1 },
      "actor_username": "alice",
      "actor_pfp": "https://...",
      "actor_display_name": "alice",
      "action_payload": { "senderId": 1, "actions": ["accept", "reject"] },
      "idempotency_key": "fr_recv_1_2",
      "created_at": "2026-03-04T10:00:00Z",
      "read_at": null,
      "resolved_at": null
    }
  ]
}
```

### Inbox List Item (General Shape)

```typescript
interface InboxEvent {
  id: number;
  user_id: number;
  actor_id: number;
  event_type: InboxEventType;
  status: "unread" | "read" | "actionable" | "resolved" | "dismissed" | "archived";
  message: string;
  resolved_message: string | null;
  target_type: string | null;    // "post", "tweet", "comment", "user"
  target_id: string | null;
  parent_type: string | null;    // "post", "tweet" (for comments)
  parent_id: string | null;
  nav_target: NavTarget;
  actor_username: string;
  actor_pfp: string;
  actor_display_name: string;
  action_payload: Record<string, any>;
  idempotency_key: string;
  created_at: string;
  read_at: string | null;
  resolved_at: string | null;
}

type InboxEventType =
  | "friend_request_received"
  | "friend_request_accepted"
  | "friend_request_rejected"
  | "post_liked"
  | "tweet_liked"
  | "post_commented"
  | "tweet_replied";

interface NavTarget {
  route: string;           // "profile" | "post"
  userId?: number;
  postId?: number | string;
  commentId?: number | string;
  view?: string;           // "comments"
}
```

### Friend Request Actionable Item

```json
{
  "event_type": "friend_request_received",
  "status": "actionable",
  "message": "@alice sent you a friend request.",
  "action_payload": {
    "senderId": 1,
    "actions": ["accept", "reject"]
  },
  "nav_target": { "route": "profile", "userId": 1 }
}
```

### Resolved Friend Request Item

```json
{
  "event_type": "friend_request_received",
  "status": "resolved",
  "message": "@alice sent you a friend request.",
  "resolved_message": "You accepted @alice's friend request.",
  "resolved_at": "2026-03-04T10:05:00Z"
}
```

### Like Notification Item

```json
{
  "event_type": "post_liked",
  "status": "unread",
  "message": "@bob liked your post.",
  "target_type": "post",
  "target_id": "456",
  "nav_target": { "route": "post", "postId": 456 }
}
```

### Reply/Comment Notification Item

```json
{
  "event_type": "post_commented",
  "status": "unread",
  "message": "@carol commented on your post: \"This is amazing!\"",
  "target_type": "comment",
  "target_id": "789",
  "parent_type": "post",
  "parent_id": "456",
  "nav_target": {
    "route": "post",
    "postId": 456,
    "commentId": 789,
    "view": "comments"
  }
}
```

---

## 7. Implementation Plan

### Phase 1: Cleanup / Rename / Stabilize ✅ COMPLETE

- [x] Created `inbox_events` table with proper schema
- [x] Created `inboxModel.js` with event CRUD, status transitions, idempotency
- [x] Created `inboxService.js` with event emitters and route handlers
- [x] Added 6 new `/inbox/*` routes to `mainController.js`
- [x] Old `notifications` table and endpoints preserved as compatibility layer

### Phase 2: Schema and Event Foundation ✅ COMPLETE

- [x] `inbox_events` table created with:
  - Event type taxonomy (7 types)
  - Status lifecycle (6 states with CHECK constraint)
  - Idempotency key with unique index
  - Navigation metadata (JSONB `nav_target`)
  - Actor snapshot columns (username, pfp, display_name)
  - Action payload for actionable events
  - Target/parent references for content linking
  - Proper indexes for user_id, status, created_at

### Phase 3: Friend Request Actionable Flow ✅ COMPLETE

- [x] `emitFriendRequestReceived()` — creates `actionable` event when friend request sent
- [x] `emitFriendRequestAccepted()` — resolves actionable event + notifies original sender
- [x] `emitFriendRequestRejected()` — resolves actionable event (no sender notification)
- [x] `handleInboxAction()` route handler for inline accept/reject
- [x] Wired into `socialService.notifications()`, `socialService.newFriend()`, `socialService.updateReqTag()`
- [x] All emissions are fire-and-forget with error isolation (won't break existing flows)

### Phase 4: Likes + Replies/Comments Inbox Generation ✅ COMPLETE

- [x] `emitPostLiked()` — creates event when post/tweet is liked (with post_type distinction)
- [x] `emitPostUnliked()` — dismisses like notification when unliked
- [x] `emitCommentCreated()` — creates event when post is commented on or tweet is replied to
- [x] Self-like/self-comment suppression (no notification for own content)
- [x] Comment preview truncation (80 chars)
- [x] Wired into `feedService.togglePostLike()` and `feedService.createPostInteraction()`

### Phase 5: Frontend Handoff Readiness ✅ COMPLETE

- [x] All 6 inbox endpoints are live and documented
- [x] Response shapes are well-defined with consistent structure
- [x] Navigation metadata provides enough data for deep-linking
- [x] Actor snapshots eliminate the need for join queries on the frontend
- [x] This report serves as the handoff document

### Remaining Work (for Codex / future passes)

- [ ] Build `InboxOverlay.jsx` frontend component (see Section 8)
- [ ] Update `MainShell.jsx` mail badge to use `/inbox/unread-count` instead of `/newNotifications`
- [ ] Deprecate `Activity.jsx` once Inbox overlay is stable
- [ ] Remove legacy shell notification endpoints after frontend migration
- [ ] Add mention detection in post/comment creation to emit mention notifications
- [ ] Add notification batching/aggregation ("@alice and 3 others liked your post")
- [ ] Add notification preferences integration (respect `rora_main_settings.notifications` toggles)

---

## 8. Codex Handoff Section

### Safe Frontend Assumptions

1. **All inbox endpoints are live** — `GET /rora/main/inbox`, `GET /rora/main/inbox/unread-count`, `POST /rora/main/inbox/read`, `POST /rora/main/inbox/read-all`, `POST /rora/main/inbox/dismiss`, `POST /rora/main/inbox/action` are all wired and functional.

2. **Events are being generated** — Friend requests, likes, and comments now create `inbox_events` rows in real-time. The old `notifications` system continues to work in parallel.

3. **Actor data is denormalized** — Each inbox event includes `actor_username`, `actor_pfp`, and `actor_display_name` directly. No need to fetch user profiles separately for display.

4. **Navigation metadata is structured** — `nav_target` provides `{ route, userId?, postId?, commentId?, view? }` for deterministic navigation. The frontend should use this to route clicks.

5. **Actionable events have action_payload** — For `friend_request_received`, the payload includes `{ senderId, actions: ["accept", "reject"] }`. The frontend should render inline action buttons for events with `status === "actionable"`.

6. **Status transitions are server-side** — The frontend should call `/inbox/read`, `/inbox/action`, or `/inbox/dismiss` to transition event status. Do not modify status client-side without server confirmation.

### UI Contracts Available

| Contract | Endpoint | Shape |
|----------|----------|-------|
| Inbox list | `GET /inbox?limit=50&offset=0&filter=all\|unread` | `{ events: InboxEvent[] }` |
| Unread count | `GET /inbox/unread-count` | `{ count: number }` |
| Mark read | `POST /inbox/read` | `{ eventId }` → `{ updated: boolean }` |
| Mark all read | `POST /inbox/read-all` | `{}` → `{ markedCount: number }` |
| Dismiss | `POST /inbox/dismiss` | `{ eventId }` → `{ dismissed: boolean }` |
| Inline action | `POST /inbox/action` | `{ eventId, action }` → `{ resolved: boolean, action }` |

### What Remains Unimplemented on Frontend

1. **InboxOverlay component** — The main overlay UI that replaces Activity.jsx
2. **Mail icon integration** — MainShell.jsx still uses the old `/newNotifications` endpoint for badge count
3. **Notification click routing** — Frontend needs to implement navigation based on `nav_target`
4. **Inline friend request actions** — Accept/reject buttons within inbox items
5. **Tab filtering** — "All" vs "Unread" tabs using the `filter` query param
6. **Empty states** — No notifications, all caught up, etc.

### How Rora Main Inbox Should Reference Aesthetic Verse Activity Overlay

The **Aesthetic Verse Activity Overlay** (`src/blocks/features/overlays/activityBlock.jsx`) is the **primary design reference** for the new Inbox overlay. It provides:

**Patterns to replicate:**
- **Overlay structure** — Top bar with title, tabs below, scrollable event list
- **Tab system** — "For You" | "Unread" (Inbox should use "All" | "Unread")
- **Selection mode** — Batch operations (Mark As Read, Mark As Unread, Delete)
- **Activity item structure** — Avatar left, message center, timestamp + unread dot right
- **Inline actions** — Accept/Deny buttons for follow requests (Inbox: Accept/Reject for friend requests)
- **Relative timestamps** — "2h", "3d", "Yesterday" etc.
- **Optimistic UI updates** — Update state immediately, revert on failure
- **Event type icons** — Different icons per event type (Heart for likes, MessageCircle for comments, UserPlus for friend requests)
- **Actor avatar display** — Single avatar or stacked avatars for aggregated events

**CSS classes to reference:**
- `.activity-pop` → `.inbox-overlay`
- `.activity-top` → `.inbox-header`
- `.activity-list` → `.inbox-list`
- `.activity-item` → `.inbox-item`
- `.activity-item.unread` → `.inbox-item.unread`
- `.activity-left` → `.inbox-item-left`
- `.activity-mid` → `.inbox-item-body`
- `.activity-right` → `.inbox-item-right`
- `.activity-inlineActions` → `.inbox-inline-actions`

### How Rora Main Inbox Must Differ from Aesthetic Verse Activity

1. **Darker theme** — Rora Main uses a darker color palette than Aesthetic Verse. No pastel accents. Background should be near-black (`#0a0a0a` to `#121212` range).

2. **No gradients** — Aesthetic Verse uses gradient accents on unread items. Rora Main Inbox should use flat, solid colors only. Unread indicator should be a subtle solid accent (e.g., a dot or left-border highlight).

3. **Feed-aligned styling** — The overlay should feel like it belongs in the Rora Main feed context, not the Verse aesthetic context. Font weights, spacing, and element sizing should match the Main feed cards.

4. **More robust architecture** — The Inbox overlay should be built to scale:
   - Support for new event types without restructuring
   - Event type → renderer mapping (similar to `rendererRegistry.js` pattern)
   - Lazy loading / infinite scroll instead of loading all at once
   - Clear separation between event rendering and event data

5. **Overlay-based, not page-based** — Inbox should be an overlay opened from the mail icon in MainShell, not a separate route like Activity.jsx. It should appear above the current view without navigating away.

### Overlay Structure for Scale

```
InboxOverlay
├── InboxHeader
│   ├── Title ("Inbox")
│   ├── TabBar (All | Unread)
│   └── Actions (Mark All Read)
├── InboxList
│   ├── InboxItem (rendered per event_type)
│   │   ├── InboxItemAvatar (actor_pfp)
│   │   ├── InboxItemBody (message + timestamp)
│   │   ├── InboxItemActions (for actionable events)
│   │   └── InboxItemIndicator (unread dot / resolved badge)
│   └── InboxItem ...
├── InboxEmpty (when no events)
└── InboxLoading (skeleton)
```

**Event type → component mapping:**

| event_type | Renderer | Icon | Click behavior |
|-----------|----------|------|----------------|
| `friend_request_received` | `FriendRequestItem` | `UserPlus` | Show profile overlay + accept/reject buttons |
| `friend_request_accepted` | `FriendAcceptedItem` | `UserCheck` | Navigate to profile |
| `post_liked` | `LikeItem` | `Heart` | Navigate to post |
| `tweet_liked` | `LikeItem` | `Heart` | Navigate to post |
| `post_commented` | `CommentItem` | `MessageCircle` | Navigate to post with comments view |
| `tweet_replied` | `CommentItem` | `MessageCircle` | Navigate to tweet with replies view |

This mapping should be a simple object/map so new event types can be added by adding one entry, not restructuring the component tree.

---

## Appendix: Files Changed in This Pass

| File | Change |
|------|--------|
| `backend-logic/roraArch/models/inboxModel.js` | **NEW** — Inbox event CRUD, status transitions, idempotency |
| `backend-logic/roraArch/services/inboxService.js` | **NEW** — Event emitters + route handlers |
| `backend-logic/roraArch/mainController.js` | **MODIFIED** — Added `import * as inbox` + 6 inbox routes |
| `backend-logic/roraArch/services/feedService.js` | **MODIFIED** — Added inbox event emission to `togglePostLike` and `createPostInteraction` |
| `backend-logic/roraArch/services/socialService.js` | **MODIFIED** — Added inbox event emission to `notifications`, `newFriend`, and `updateReqTag` |
| Supabase migration | **APPLIED** — Created `inbox_events` table with indexes and constraints |

## Appendix: Legacy Endpoints (Preserved, Not Modified)

These endpoints continue to work unchanged. They will be deprecated after Codex builds the frontend Inbox overlay:

- `POST /rora/main/notifications`
- `GET /rora/main/newNotifications`
- `GET /rora/main/previousFrndReq`
- `POST /rora/main/updateTag`
- `POST /rora/main/friendsList`
- `POST /rora/main/remove`
- `POST /rora/main/friend-request/cancel`
