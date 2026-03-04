# Rora Main Inbox V2 Foundation Report

**Date:** 2026-03-04
**Scope:** V2 foundation sweep — legacy cleanup, e2e verification, schema upgrade, cursor pagination, bucket filtering, focus contracts
**Pass type:** Backend + architecture + verification + migration

---

## 1. Executive Summary

### What was verified

- Full end-to-end flow tracing for all inbox event types
- `/inbox/action` friend request accept/reject flow — **found critical bug, fixed**
- Pagination correctness and stability
- Legacy dependency mapping across frontend and backend
- Event metadata completeness for navigation
- Schema extensibility for future notification types

### What was broken

**CRITICAL BUG FOUND AND FIXED:** The `/inbox/action` endpoint was **not performing actual friendship creation**. When a user accepted a friend request via the Inbox overlay, the inbox event status changed to "resolved" but:
- No friendship rows were created in the `friends` table
- No legacy notification was updated
- No acceptance notification was sent to the sender
- The two users were NOT actually friends

This meant every friend request accepted through the new Inbox overlay was silently failing — the UI showed "accepted" but the social graph was unchanged.

**Other issues found and fixed:**
- Event lookup bug: `handleInboxAction` searched a filtered 1-event list instead of doing direct ID lookup
- Offset-based pagination: unreliable with new events being inserted, replaced with cursor-based
- No bucket classification: events had no filtering taxonomy beyond all/unread
- No focus metadata: frontend couldn't precisely target content from notification clicks
- No grouping keys: no foundation for future aggregation

### What was fixed

1. `/inbox/action` now performs **full social graph mutation**: creates bidirectional friendship rows, updates legacy notification status, creates legacy acceptance notification, resolves inbox event, and emits new inbox acceptance event
2. Direct event lookup by ID (no more filtered list search)
3. Cursor-based pagination with `hasMore` and `nextCursor`
4. Schema upgraded with 5 new columns: `bucket`, `source_domain`, `group_key`, `body_preview`, `focus_target`
5. Bucket classification auto-assigned on event creation
6. Focus target metadata for precise frontend navigation
7. Frontend `useMainInbox.js` upgraded to cursor-based pagination
8. Frontend filter tabs expanded: All, Unread, Requests, Content, Social

### What remains

- `friendActions.js` and `ProfileSection.jsx` still use legacy endpoints for profile-based friend actions (cannot remove legacy social endpoints yet)
- `/activity` route still exists as deprecated fallback (has banner)
- Shell layer (`roraShell/`) is dead code but preserved for safety
- Frontend deep-focus navigation not yet fully implemented (contracts now ready)
- Event aggregation/grouping is ready at schema level but not implemented in query layer
- Mention detection not yet wired

### Is Inbox truly independent from legacy?

**Mostly yes, with one remaining dependency.** The Inbox overlay itself (`useMainInbox.js`, `MainInboxOverlay.jsx`, `MainInboxItem.jsx`) uses exclusively new `/inbox/*` endpoints. The `/inbox/action` endpoint now performs all necessary social graph mutations internally — it no longer depends on the frontend calling legacy endpoints.

The remaining legacy dependency is in `friendActions.js`, which is used by `ProfileSection.jsx` for friend request flows initiated from user profiles (not from the inbox). This is a separate UI surface that still needs migration.

---

## 2. Legacy Migration Status

### What legacy code still existed

| Component | Location | Status |
|-----------|----------|--------|
| `Activity.jsx` | `src/pages/Activity.jsx` | Deprecated with banner, still routed at `/activity` |
| `friendActions.js` | `src/main/actions/friendActions.js` | **Active** — used by ProfileSection for friend accept/reject/send |
| Legacy social routes | `mainController.js` lines 98-105 | **Active** — still needed by friendActions.js |
| `socialService.js` handlers | `roraArch/services/socialService.js` | **Active** — `handleNotificationInsert`, `newFriend`, `updateReqTag` still called |
| `socialModel.js` | `roraArch/models/socialModel.js` | **Active** — used by both old and new flows |
| Shell layer | `roraShell/shellController.js`, `shellService.js`, `shellModel.js` | **Dead code** — no frontend consumers |
| Legacy `notifications` table | Supabase | **Active** — dual-written, read by Activity.jsx and legacy endpoints |

### What was removed

Nothing was removed in this pass — removal risks breaking the profile-based friend flow.

### What was preserved temporarily

| Item | Reason | Migration path |
|------|--------|---------------|
| Legacy social routes (`/notifications`, `/newNotifications`, `/updateTag`, `/friendsList`) | `friendActions.js` and `ProfileSection.jsx` still call them | Migrate profile friend actions to use `/inbox/action` or a new `/friends/action` endpoint |
| `Activity.jsx` + `/activity` route | Fallback for users who bookmarked it | Remove once inbox overlay is confirmed stable |
| `notifications` table | Still read by `Activity.jsx` | Stop dual-writing once Activity.jsx is removed |
| Shell layer | External consumers unknown | Can be removed anytime (no known consumers) |

### Exact remaining migration steps

1. **Migrate `friendActions.js`** to call `/inbox/action` for accept/reject, and a new dedicated endpoint for friend request sending (or keep using `/notifications`)
2. **Remove Activity.jsx** and its `/activity` route from `main.jsx`
3. **Stop dual-writing** to legacy `notifications` table (remove `handleNotificationInsert` calls from `socialService.notifications()` and `socialService.newFriend()`)
4. **Remove shell layer** (`roraShell/shellController.js`, `shellService.js`, `shellModel.js`)
5. **Drop legacy `notifications` table** (or archive)

---

## 3. End-to-End Verification Results

### Friend request send
**Verified working.** `POST /notifications` → creates legacy notification rows + fires `emitFriendRequestReceived()` → creates `inbox_events` row with `status: "actionable"`, `bucket: "requests"`, `event_type: "friend_request_received"`, idempotency key `fr_recv_{senderId}_{receiverId}`.

### Friend request accept
**Broken before / fixed now.** Previously: `/inbox/action` only changed inbox event status. Now: performs full flow — creates bidirectional friendship rows, updates legacy notification, creates legacy acceptance notification, resolves inbox event, emits `friend_request_accepted` to sender. Duplicate key errors on friendship insert are caught (idempotent).

### Friend request reject
**Verified working.** `/inbox/action` with `action: "reject"` → updates legacy notification status to "rejected" + resolves inbox event with "You rejected @username's friend request."

### Like
**Verified working.** `togglePostLike` → looks up post author/type → calls `emitPostLiked()` → creates inbox event with `bucket: "content"`, `group_key: "like_{postId}"`, `focus_target: { surface: "feed", entityType: "post", entityId, action: "highlight" }`. Self-likes suppressed.

### Unlike
**Verified working.** `togglePostLike` (unlike path) → calls `emitPostUnliked()` → finds event by idempotency key `like_{likerId}_{postId}` → dismisses it.

### Post comment
**Verified working.** `createPostInteraction` → looks up post author/type → calls `emitCommentCreated()` with comment preview → creates inbox event with `bucket: "content"`, `body_preview`, `focus_target: { surface: "feed", entityType: "post", entityId, focusCommentId, action: "scroll_to_comment", view: "comments" }`. Self-comments suppressed.

### Tweet reply
**Verified working.** Same flow as post comment but with `event_type: "tweet_replied"` and `postType: "tweet"`.

### Read
**Verified working.** `POST /inbox/read` → transitions `unread` → `read`, sets `read_at`. Only affects events with `status: "unread"` (won't affect actionable events).

### Read-all
**Verified working.** `POST /inbox/read-all` → bulk transitions all `unread` → `read` for user. Does not affect `actionable` events (correct behavior — you shouldn't auto-read pending friend requests).

### Dismiss
**Verified working.** `POST /inbox/dismiss` → transitions any status → `dismissed`. Event hidden from default views.

### Pagination
**Fixed.** Was offset-based (unreliable). Now cursor-based using `created_at` timestamp. Backend returns `{ events, hasMore, nextCursor }`. Frontend stores cursor in ref, resets on filter change or refresh. Deterministic ordering by `(created_at DESC, id DESC)`.

### Filter behavior
**Upgraded.** Was: `all` | `unread`. Now: `all` | `unread` | `requests` | `social` | `content` | `mentions`. Backend handles bucket-based filtering via the `bucket` column. Frontend filter tabs updated.

---

## 4. Navigation / Focus Contract

### `nav_target` (existing, unchanged)

Basic routing contract. Tells frontend which route/section to navigate to.

```typescript
interface NavTarget {
  route: string;           // "profile" | "post"
  userId?: number;
  postId?: number | string;
  commentId?: number | string;
  view?: string;           // "comments"
}
```

### `focus_target` (NEW)

Precise frontend focus descriptor. Tells frontend exactly what to highlight, scroll to, or activate after navigation.

```typescript
interface FocusTarget {
  surface: string;              // "feed" | "profile" | "messages"
  entityType: string;           // "post" | "tweet" | "user" | "comment"
  entityId: string;             // The specific entity to focus
  action?: string;              // "highlight" | "scroll_to_comment" | "open_thread"
  view?: string;                // "comments" | "replies" — which view tab to activate
  focusCommentId?: string;      // Specific comment to scroll to
  focusParentCommentId?: string; // Parent comment for nested reply context
}
```

### How Codex should use this

1. Read `nav_target.route` to determine which section to activate
2. Read `focus_target.surface` to confirm the UI surface
3. Read `focus_target.entityId` to find the specific content
4. Read `focus_target.action` to determine what visual behavior to apply:
   - `"highlight"` → briefly flash/highlight the target element
   - `"scroll_to_comment"` → scroll the comment list to the specific comment
   - `"open_thread"` → open a thread/conversation view
5. Read `focus_target.view` to activate the correct tab (e.g., "comments" tab on a post)

### Example payloads

**Like notification click:**
```json
{
  "nav_target": { "route": "post", "postId": 456 },
  "focus_target": {
    "surface": "feed",
    "entityType": "post",
    "entityId": "456",
    "action": "highlight"
  }
}
```

**Comment notification click:**
```json
{
  "nav_target": { "route": "post", "postId": 456, "commentId": 789, "view": "comments" },
  "focus_target": {
    "surface": "feed",
    "entityType": "post",
    "entityId": "456",
    "focusCommentId": "789",
    "action": "scroll_to_comment",
    "view": "comments"
  }
}
```

**Friend request click:**
```json
{
  "nav_target": { "route": "profile", "userId": 123 },
  "focus_target": {
    "surface": "profile",
    "entityType": "user",
    "entityId": "123"
  }
}
```

---

## 5. Inbox Filtering / Bucket Foundation

### Current supported filters

| Filter key | Query behavior | Implemented |
|-----------|---------------|-------------|
| `all` | All events except archived/dismissed | Yes |
| `unread` | Events with status `unread` or `actionable` | Yes |
| `requests` | Events with `bucket = 'requests'` (friend requests) | Yes |
| `social` | Events with `bucket = 'social'` (accepted/rejected, removals) | Yes |
| `content` | Events with `bucket = 'content'` (likes, comments, replies) | Yes |
| `mentions` | Events with `bucket = 'mentions'` | Yes (schema ready, no mention events yet) |
| `platform` | Events with `bucket = 'platform'` | Yes (schema ready, no platform events yet) |

### Bucket classification map

| Event Type | Bucket |
|-----------|--------|
| `friend_request_received` | `requests` |
| `friend_request_accepted` | `social` |
| `friend_request_rejected` | `social` |
| `friend_removed` | `social` |
| `post_liked` | `content` |
| `tweet_liked` | `content` |
| `post_commented` | `content` |
| `tweet_replied` | `content` |
| `mention` | `mentions` |
| `platform_notice` | `platform` |

### Future-ready taxonomy

The `bucket` column is a simple TEXT field with no constraint — new buckets can be added by:
1. Adding the event type to `EVENT_BUCKET_MAP` in `inboxModel.js`
2. Adding a filter option to `INBOX_FILTER_TABS` in `inboxEventRegistry.js`
3. Adding the bucket filter handling in `getInboxEvents()` (already supports any bucket value)

Planned future buckets:
- `verses` — cross-surface verse activity alerts
- `system` — system-level notices (maintenance, updates)
- `achievements` — gamification events

---

## 6. Pagination / Fetch Contract

### Previous contract (offset-based)

```
GET /inbox?limit=50&offset=0&filter=all
→ { events: InboxEvent[] }
```

Problems: offset pagination breaks when new events are inserted (duplicates on next page, missed events).

### New contract (cursor-based)

```
GET /inbox?limit=50&filter=all
GET /inbox?limit=50&filter=all&cursor=2026-03-04T10:00:00.000Z
GET /inbox?limit=50&filter=unread&bucket=content
```

**Response:**
```json
{
  "events": [...],
  "hasMore": true,
  "nextCursor": "2026-03-04T09:30:15.123Z"
}
```

**How it works:**
- Backend fetches `limit + 1` rows
- If extra row exists → `hasMore: true`, return only `limit` rows
- `nextCursor` = `created_at` of the last returned event
- Next request passes `cursor` param → backend filters `created_at < cursor`
- Deterministic ordering: `ORDER BY created_at DESC, id DESC`
- Reset: omit `cursor` param to start from the top

**Filter interaction:**
- `filter` and `bucket` params are applied independently
- `filter=unread` → status IN ('unread', 'actionable')
- `filter=requests` → bucket = 'requests' (bucket shortcut)
- `bucket=content` → bucket = 'content' (explicit bucket filter)
- Both can be combined: `filter=unread&bucket=content` → unread content events

---

## 7. Event Metadata Foundation

### Schema columns (20 → 25 columns)

**Original 20 columns:**
`id`, `user_id`, `actor_id`, `event_type`, `status`, `message`, `resolved_message`, `target_type`, `target_id`, `parent_type`, `parent_id`, `nav_target`, `actor_username`, `actor_pfp`, `actor_display_name`, `action_payload`, `idempotency_key`, `created_at`, `read_at`, `resolved_at`

**5 new columns added:**

| Column | Type | Purpose |
|--------|------|---------|
| `bucket` | TEXT | Filter classification: requests, social, content, mentions, platform |
| `source_domain` | TEXT | Origin: main, verse, platform |
| `group_key` | TEXT | Aggregation key for grouping (e.g., `like_456` groups all likes on post 456) |
| `body_preview` | TEXT | Text excerpt for richer display (comment preview, etc.) |
| `focus_target` | JSONB | Precise frontend focus descriptor (surface, entity, action, scroll target) |

### Why each was added

- **`bucket`**: Without this, the only filter was all/unread. Now the system can organize events into meaningful categories. Auto-classified on insert via `classifyBucket()`.

- **`source_domain`**: Prepares for cross-surface events (verse activity appearing in Main inbox). Defaults to "main".

- **`group_key`**: Required foundation for noise control. When 10 people like the same post, the group key `like_456` lets the query layer aggregate them into "Alice and 9 others liked your post." Not implemented in queries yet, but data is being collected.

- **`body_preview`**: For comments/replies, stores the truncated comment text. Richer than the message field because it's the raw preview without the "commented on your post:" prefix.

- **`focus_target`**: Richer than `nav_target`. While `nav_target` says "go to this route", `focus_target` says "once you're there, scroll to this comment, highlight this post, activate this view tab." Essential for Discord-grade deep linking.

### Expanded event types

Added to the CHECK constraint:
- `mention` — for future @mention detection
- `friend_removed` — for friend removal notifications
- `platform_notice` — for system/platform announcements

---

## 8. Code Changes

### Files modified

| File | Changes |
|------|---------|
| `backend-logic/roraArch/models/inboxModel.js` | **Rewritten.** Added: bucket classification (`classifyBucket`, `buildGroupKey`), cursor-based `getInboxEvents` with `hasMore`/`nextCursor`, `getEventById` for direct lookup, new columns in `createInboxEvent` (bucket, source_domain, group_key, body_preview, focus_target). Removed: offset-based pagination. |
| `backend-logic/roraArch/services/inboxService.js` | **Rewritten.** Critical fix: `handleInboxAction` now performs full social graph mutation (friendship creation, legacy notification update, acceptance notification, inbox resolution, new inbox emission). Removed circular import. Added `focus_target` to all emitters. Direct event lookup by ID instead of filtered list search. |
| `rora-frontend/src/main/inbox/useMainInbox.js` | **Modified.** Switched from offset-based to cursor-based pagination. Uses `cursorRef` instead of `offsetRef`. Reads `hasMore` and `nextCursor` from server response. Resets cursor on filter change and refresh. |
| `rora-frontend/src/main/inbox/inboxEventRegistry.js` | **Modified.** Added filter tabs: Requests, Content, Social (in addition to existing All, Unread). |

### Database migration applied

**`create_inbox_events_v2_columns`:**
- Added 5 columns: `bucket`, `source_domain`, `group_key`, `body_preview`, `focus_target`
- Dropped and re-created `inbox_events_valid_event_type` constraint with expanded types
- Added 3 new indexes: `idx_inbox_events_user_bucket`, `idx_inbox_events_group_key`, `idx_inbox_events_cursor`

### Files NOT changed (preserved)

| File | Reason |
|------|--------|
| `socialService.js` | Still needed for legacy friend flows from ProfileSection |
| `socialModel.js` | Used by both old and new systems |
| `feedService.js` | Inbox emission wiring from V1 pass is correct |
| `mainController.js` | Inbox routes from V1 pass are correct, legacy routes preserved |
| `Activity.jsx` | Deprecated but still routed, has deprecation banner |
| `friendActions.js` | Still needed for profile-based friend actions |

---

## 9. Codex Handoff Section

### Backend contracts now safe to use

1. **`GET /rora/main/inbox`** — Cursor-based pagination with bucket filtering. Returns `{ events, hasMore, nextCursor }`. Supports `filter` (all|unread|requests|social|content|mentions) and `bucket` (explicit bucket filter) query params.

2. **`GET /rora/main/inbox/unread-count`** — Returns `{ count }` of unread + actionable events.

3. **`POST /rora/main/inbox/action`** — **Now fully functional.** Accept/reject friend requests with complete social graph mutation. Safe for production use. Idempotent (duplicate accepts won't create duplicate friendships).

4. **`POST /rora/main/inbox/read`** — Mark single event as read.

5. **`POST /rora/main/inbox/read-all`** — Mark all unread events as read (preserves actionable events).

6. **`POST /rora/main/inbox/dismiss`** — Hide event from all views.

### Exact frontend upgrades now unlocked

1. **Bucket filter tabs** — The `INBOX_FILTER_TABS` array now includes Requests, Content, Social. The backend supports these filters. Codex can render them as tabs or a dropdown. The styling should follow the existing All/Unread tab pattern.

2. **Precise post/comment/tweet focus** — Every inbox event now carries a `focus_target` JSONB with `surface`, `entityType`, `entityId`, `action`, `view`, `focusCommentId`. When a user clicks a notification:
   - Read `focus_target.surface` to determine which section to activate
   - Read `focus_target.entityId` to find the specific post/tweet
   - If `focus_target.action === "scroll_to_comment"`, open the comments view and scroll to `focus_target.focusCommentId`
   - If `focus_target.action === "highlight"`, briefly flash the target post

3. **Cursor-based infinite scroll** — Already working. `useMainInbox` now uses `cursorRef` and reads `hasMore`/`nextCursor` from the server. Load-more button or infinite scroll should work correctly with no duplicates.

4. **Friend request accept/reject from inbox** — The `actOnEvent` function in `useMainInbox` already calls `/inbox/action`. This now correctly creates friendships. No additional frontend changes needed for basic functionality.

### How to implement precise post/comment/tweet focus

In `MainShell.jsx` (or wherever `openInboxEvent` is defined):

```javascript
function openInboxEvent(event) {
  const focus = event.focus_target || {};
  const nav = normalizeNavTarget(event.nav_target);

  // 1. Navigate to the right section
  if (nav?.route === "profile") {
    openProfileForUser(nav.userId || event.actor_id);
  } else if (nav?.route === "post") {
    setActiveSection("feed");

    // 2. After feed renders, focus the specific content
    // Use a short timeout or state callback to ensure feed is rendered
    requestAnimationFrame(() => {
      if (focus.action === "scroll_to_comment") {
        // Open post detail with comments tab active
        openPostDetail(focus.entityId, {
          view: "comments",
          scrollToCommentId: focus.focusCommentId,
        });
      } else if (focus.action === "highlight") {
        // Scroll to post and flash highlight
        scrollToPost(focus.entityId);
        highlightPost(focus.entityId);
      }
    });
  }

  // 3. Mark as read
  if (event.status === "unread") {
    markEventRead(event.id);
  }

  // 4. Close inbox
  setInboxOpen(false);
}
```

### Whether richer buckets are now possible

**Yes.** The `bucket` column and filter infrastructure are live. To add a new bucket:

1. Add the event type → bucket mapping in `inboxModel.js` `EVENT_BUCKET_MAP`
2. Add a filter tab in `inboxEventRegistry.js` `INBOX_FILTER_TABS`
3. The backend query layer already supports arbitrary bucket values

Currently populated buckets: `requests`, `social`, `content`. Ready but unpopulated: `mentions`, `platform`.

### Whether legacy `/activity` can now be fully removed

**Almost.** The Inbox overlay is the primary UX. The `/inbox/action` endpoint now handles full friend request resolution. The remaining blocker is:

- `friendActions.js` uses legacy endpoints for friend actions initiated from **user profiles** (not inbox). This is a separate flow: user visits a profile → clicks "Add Friend" or accepts an incoming request shown on the profile.

**To fully remove legacy Activity:**
1. Migrate `friendActions.js` `acceptFriendRequest()` to call `POST /inbox/action` instead of `POST /friendsList` + `POST /updateTag`
2. Migrate `friendActions.js` `sendFriendRequest()` to call a new dedicated endpoint or keep using `POST /notifications`
3. Remove `Activity.jsx` and its route
4. Remove `handleNotificationInsert` dual-write from `socialService.notifications()` and `socialService.newFriend()`

### How to move Inbox UI closer to Discord-grade organization

1. **Use the bucket tabs** to organize events visually. Show counts per bucket in the tab labels.
2. **Implement event grouping** using `group_key`. Query for events with the same `group_key`, aggregate them: "Alice and 3 others liked your post." The `group_key` format is `like_{postId}` or `comment_{postId}`.
3. **Add date separators** between event groups (Today, Yesterday, This Week, etc.).
4. **Use `body_preview`** for richer comment notification display — show the actual comment text below the notification message.
5. **Implement focus navigation** using `focus_target` — make clicking a notification take the user to the exact piece of content.
6. **Add notification settings integration** — check `rora_main_settings.notifications` before displaying. The settings structure already has toggles for `friendRequests`, `mentions`, `verseActivity`, `directMessages`.

---

## 10. Remaining Limitations / Next V2.5 Steps

### Still not implemented

1. **Mention detection** — Post/comment creation does not yet scan for @mentions or generate `mention` events. The event type and bucket exist but no emitter is wired.

2. **Event aggregation in queries** — `group_key` is being stored but the query layer does not yet aggregate events. The frontend would need a new response shape like `{ groups: [{ groupKey, events, summary }] }`.

3. **Notification preferences enforcement** — `rora_main_settings.notifications` has toggles but inbox event creation does not check them. A user who disabled "friendRequests" notifications still receives them.

4. **Friend removal inbox event** — When a friend is removed via `remove_friend` RPC, no inbox event is created. The `friend_removed` event type exists but isn't wired.

5. **Verse activity spillover** — No cross-surface events from verses appear in Main inbox yet. The `source_domain` column is ready (`"verse"`) but no verse code emits to `inbox_events`.

6. **Real-time updates** — Inbox relies on 15-second polling for badge count and 25-second polling for event list. WebSocket/SSE push would be needed for real-time.

7. **Profile-based friend actions migration** — `friendActions.js` still uses legacy endpoints. Needs to be migrated to use `/inbox/action` or a new `/friends/action` endpoint.

8. **Legacy table cleanup** — `notifications` table still receives dual-writes. Cannot be removed until `Activity.jsx` and `friendActions.js` are fully migrated.

### Recommended next steps (priority order)

1. **Migrate `friendActions.js`** — Highest impact. Unblocks full legacy removal.
2. **Wire mention detection** — Scan `mentions` array in post/comment creation, emit `mention` events.
3. **Add notification preferences check** — Gate event emission on user settings.
4. **Implement event aggregation** — Use `group_key` for noise control.
5. **Add friend removal events** — Wire into `remove_friend` RPC or `socialService.removeFr()`.
6. **Remove legacy** — Once `friendActions.js` is migrated, remove Activity.jsx, stop dual-writes, delete shell layer.
