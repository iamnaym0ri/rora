# Messaging V2 Foundation Pass — Report

## Executive Summary

This pass delivers the backend + database + contract foundations for Discord-like messaging in Rora Main. All changes are backend/DB/contract-only — no frontend UI was built (that's the Codex handoff).

### What Changed

1. **Capability gate expanded** — All verses with standard DM tables now support preview/reply from Main (not just aesthetics)
2. **Hardcoded verseType bug fixed** — `OPEN_DM_THREAD` in `verseNav.jsx` now resolves verseType from context instead of hardcoding "aesthetics"
3. **Look Into full thread mode** — 3 new endpoints: view messages, send replies (with attachments/GIFs), mark read
4. **Real unread tracking** — `dm_members.last_read_at` column added; unread counts computed from actual message timestamps
5. **Attachments + GIFs** — `dm_messages.attachments` JSONB column; multipart upload support in Look Into send
6. **Since-cursor polling** — Main message threads support `?since=` parameter for incremental fetch
7. **RLS policies** — All messaging tables have RLS enabled with membership-scoped SELECT policies for safe Supabase Realtime
8. **VC foundation** — 4 new tables + 7 endpoints for call session lifecycle, webhook ingestion with idempotency
9. **Enter Verse URL contract** — Canonical deep link format: `/verse/:verseKey?surface=messaging&threadId=:threadId`

---

## DB Migrations

### Migration 1: `add_dm_members_last_read_at_and_dm_messages_attachments`
```sql
ALTER TABLE dm_members ADD COLUMN IF NOT EXISTS last_read_at TIMESTAMPTZ DEFAULT NULL;
ALTER TABLE dm_messages ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT NULL;
ALTER TABLE main_messages ADD COLUMN IF NOT EXISTS attachments JSONB DEFAULT NULL;
```

### Migration 2: `create_vc_foundation_tables`
```sql
CREATE TABLE call_sessions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  creator_user_id BIGINT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('main', 'verse')),
  verse_key TEXT DEFAULT NULL,
  thread_id BIGINT DEFAULT NULL,
  mode TEXT NOT NULL DEFAULT 'vc' CHECK (mode IN ('vc', 'stage')),
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'active', 'ended')),
  provider TEXT DEFAULT NULL,
  provider_room_id TEXT DEFAULT NULL,
  max_participants INT DEFAULT 25,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ DEFAULT NULL
);

CREATE TABLE call_participants (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id BIGINT NOT NULL REFERENCES call_sessions(id) ON DELETE CASCADE,
  user_id BIGINT DEFAULT NULL,
  subaccount_id BIGINT DEFAULT NULL,
  role TEXT NOT NULL DEFAULT 'participant' CHECK (role IN ('host', 'participant', 'listener')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  left_at TIMESTAMPTZ DEFAULT NULL
);

CREATE TABLE call_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id BIGINT NOT NULL REFERENCES call_sessions(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE call_webhook_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB DEFAULT '{}',
  processed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, event_id)
);
```

### Migration 3: `enable_rls_messaging_tables_for_realtime`
- Enables RLS on: `main_messages`, `main_message_threads`, `main_message_participants`, `dm_messages`, `dm_threads`, `dm_members`
- SELECT policies scoped to thread membership (main: user_id match, verse: subaccount ownership)
- Service role bypass policies for server-side writes
- No direct client INSERT/UPDATE/DELETE allowed

---

## API Contracts

### Look Into Endpoints

#### GET `/rora/main/messages/look-into`
**Response:**
```json
{
  "summaries": [{
    "verseKey": "aesthetics",
    "verseName": "Aesthetics",
    "subaccountId": 123,
    "unreadCount": 5,
    "lastMessage": {
      "senderName": "Alice",
      "body": "Hey check this out...",
      "sentAt": "2026-03-06T...",
      "threadId": 42,
      "threadTitle": null
    },
    "hasUnread": true,
    "enterVerseUrl": "/verse/aesthetics?surface=messaging&threadId=42",
    "capabilities": { "canReply": true, "canPreview": true, "canSendMedia": true, "canEnterVerse": true },
    "threads": [{
      "threadId": 42,
      "title": null,
      "isGroup": false,
      "otherParties": [{ "subaccountId": 456, "displayName": "Alice", "pfp": "..." }],
      "lastMessagePreview": "Hey check this out...",
      "lastMessageAt": "2026-03-06T...",
      "unreadCount": 3,
      "enterVerseUrl": "/verse/aesthetics?surface=messaging&threadId=42",
      "capabilities": { "canReply": true, "canPreview": true, "canSendMedia": true, "canEnterVerse": true }
    }],
    "navTarget": { "verseKey": "aesthetics", "surface": "messaging", "params": { "threadId": 42 } }
  }]
}
```

#### GET `/rora/main/messages/look-into/thread`
**Query:** `?verseKey=aesthetics&threadId=42&limit=40&since=<cursor>`
**Response:**
```json
{
  "threadId": 42,
  "verseKey": "aesthetics",
  "thread": { "id": 42, "verse_type": "aesthetics", "is_group": false, "title": null },
  "messages": [{
    "messageId": 1001,
    "threadId": 42,
    "senderSubaccountId": 456,
    "senderDisplayName": "Alice",
    "senderPfp": "...",
    "text": "Hello!",
    "attachments": [],
    "replyToMessageId": null,
    "createdAt": "2026-03-06T..."
  }],
  "selfSubaccountId": 123,
  "pagination": { "hasMore": false, "nextCursor": "2026-03-06T...|1001" },
  "enterVerseUrl": "/verse/aesthetics?surface=messaging&threadId=42"
}
```

#### POST `/rora/main/messages/look-into/send`
**Body (multipart/form-data):**
```json
{
  "verseKey": "aesthetics",
  "threadId": 42,
  "text": "Hello!",
  "replyToMessageId": null,
  "gif": { "provider": "tenor", "id": "abc123", "url": "https://..." }
}
```
**+ Files:** `attachments[]` (up to 4, 50MB each)

**Response:**
```json
{
  "success": true,
  "message": {
    "messageId": 1002,
    "threadId": 42,
    "senderSubaccountId": 123,
    "senderDisplayName": "You",
    "text": "Hello!",
    "attachments": [{ "type": "image", "url": "...", "name": "photo.jpg", "size": 12345 }],
    "createdAt": "2026-03-06T..."
  }
}
```

#### POST `/rora/main/messages/look-into/read`
**Body:** `{ "verseKey": "aesthetics", "threadId": 42 }`
**Response:** `{ "ok": true, "unreadCount": 0 }`

### Verse-Side Read Endpoint

#### POST `/verses/dm/read`
**Body:** `{ "verseType": "aesthetics", "threadId": 42 }`
**Response:** `{ "ok": true, "lastReadAt": "2026-03-06T..." }`

### Main Messages Since-Cursor Polling

#### GET `/rora/main/messages/threads/:threadId?since=<cursor>`
**Cursor format:** `<created_at>|<id>` (e.g., `2026-03-06T12:00:00.000Z|1001`)

Returns only messages newer than cursor, in ascending chronological order.

### Call (VC) Endpoints

| Method | Path | Body | Response |
|--------|------|------|----------|
| POST | `/rora/main/calls/create` | `{ scope, threadId?, verseKey?, mode, participants? }` | `{ session, isExisting }` |
| POST | `/rora/main/calls/join` | `{ sessionId }` | `{ session, participant }` |
| POST | `/rora/main/calls/token` | `{ sessionId }` | `{ provider, roomId, token, status }` |
| POST | `/rora/main/calls/end` | `{ sessionId }` | `{ session }` |
| POST | `/rora/main/calls/leave` | `{ sessionId }` | `{ ok }` |
| GET | `/rora/main/calls/active` | `?threadId=...` | `{ activeCall }` |
| POST | `/rora/main/calls/webhook` | Provider-specific payload | `{ ok }` |

---

## Files Changed

| File | Change |
|------|--------|
| `roraArch/contracts/verseCapabilityGate.js` | All verses now default to full DM capabilities |
| `roraArch/contracts/lookIntoContract.js` | V2 contract with thread summaries, capabilities, attachments |
| `roraArch/services/lookIntoService.js` | Full rewrite: 4 handlers (summaries, thread, send, read) |
| `roraArch/services/callService.js` | **NEW** — VC foundation (7 handlers) |
| `roraArch/models/messagingModel.js` | Added `since` cursor support to `getThreadFromDb` |
| `roraArch/services/messagingService.js` | Passes `since` query param through |
| `roraArch/mainController.js` | 11 new routes (4 look-into, 7 calls) |
| `verseArch/verseService.js` | Added `markDmThreadRead`, auto-update sender's `last_read_at` on send |
| `verseArch/verseController.js` | Added `POST /verses/dm/read` |
| `rora-frontend/src/verseNav.jsx` | Fixed OPEN_DM_THREAD verseType to resolve from context |

---

## Verified Flows

1. **Frontend build** — Clean (no errors)
2. **Backend imports** — Valid (fails only on missing env vars, expected)
3. **DB migrations** — All 3 applied successfully
4. **Capability gate** — anime/tech/car now have `"verse.messaging.reply": "full"` and `"verse.thread.preview": "full"`
5. **Enter Verse URL** — Canonical format defined and returned in all Look Into responses

### Not Verified (requires running server with env):
- End-to-end message send/receive through Look Into
- Unread count accuracy after mark-read
- VC session lifecycle
- RLS policies with Supabase Realtime subscriptions

---

## Codex Handoff

### How to Build Look Into Chat UI

1. **Thread list**: Call `GET /rora/main/messages/look-into` → render `summaries[].threads[]` as thread cards
2. **Open thread**: Call `GET /rora/main/messages/look-into/thread?verseKey=X&threadId=Y` → render `messages[]` in chat view
3. **Send message**: `POST /rora/main/messages/look-into/send` with multipart form (text + attachments)
4. **Mark read**: `POST /rora/main/messages/look-into/read` when thread is opened/focused
5. **Enter Verse**: Navigate to `summary.enterVerseUrl` or `thread.enterVerseUrl`

### How to Send as Subaccount Mask

The backend handles identity masking automatically:
- User authenticates via Main session (`req.session.user.id`)
- Backend resolves the user's subaccount for the target verse
- Message is stored with `sender_subaccount_id` = the verse subaccount
- Main user identity is NEVER exposed in verse DM tables

Codex just needs to send `{ verseKey, threadId, text }` — the backend does the rest.

### How to Use enterVerseUrl

```jsx
// From Look Into summary or thread
const handleEnterVerse = (summary) => {
  navigate(summary.enterVerseUrl);
  // URL format: /verse/aesthetics?surface=messaging&threadId=42
};
```

**Note:** verseNav.jsx still needs to parse `surface` and `threadId` query params and auto-trigger `OPEN_DM_THREAD`. This is a frontend task for Codex:

```jsx
// Add to verseNav.jsx alongside focusPostIdFromQuery
const threadIdFromQuery = useMemo(() => {
  const query = new URLSearchParams(location.search || "");
  return String(query.get("threadId") || "").trim();
}, [location.search]);

const surfaceFromQuery = useMemo(() => {
  const query = new URLSearchParams(location.search || "");
  return String(query.get("surface") || "").trim();
}, [location.search]);

// Then in a useEffect, when surfaceFromQuery === "messaging" && threadIdFromQuery:
// emitIntent("OPEN_DM_THREAD", { threadId: threadIdFromQuery, verseType: verseName });
```

### How to Implement Polling/Realtime

#### Polling (fallback, always works):

```javascript
// Active thread: poll every 3-5s
const pollThread = async (threadId, lastCursor) => {
  const res = await axios.get(`/rora/main/messages/threads/${threadId}`, {
    params: { since: lastCursor, limit: 50 }
  });
  // Append res.data.messages to local state
  // Update lastCursor = res.data.pagination.nextSince
};

// For Look Into verse threads:
const pollLookIntoThread = async (verseKey, threadId, lastCursor) => {
  const res = await axios.get('/rora/main/messages/look-into/thread', {
    params: { verseKey, threadId, since: lastCursor, limit: 50 }
  });
  // Append res.data.messages, update cursor
};
```

Polling strategy:
- **Active thread open**: Poll every 3s
- **Thread list visible**: Poll every 15s
- **App backgrounded**: Poll every 60s
- **After send**: Immediate refresh (no wait)

#### Supabase Realtime (preferred):

```javascript
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Subscribe to new messages in active Main thread
const channel = supabase
  .channel(`main_thread_${threadId}`)
  .on('postgres_changes', {
    event: 'INSERT',
    schema: 'public',
    table: 'main_messages',
    filter: `thread_id=eq.${threadId}`
  }, (payload) => {
    // payload.new = inserted row
    appendMessage(payload.new);
    updateThreadPreview(threadId, payload.new);
  })
  .subscribe();

// Subscribe to verse DM messages (Look Into)
const verseDmChannel = supabase
  .channel(`verse_dm_${threadId}`)
  .on('postgres_changes', {
    event: 'INSERT',
    schema: 'public',
    table: 'dm_messages',
    filter: `thread_id=eq.${threadId}`
  }, (payload) => {
    appendMessage(normalizeVerseDmMessage(payload.new));
  })
  .subscribe();

// Cleanup when switching threads
const cleanup = () => {
  supabase.removeChannel(channel);
  supabase.removeChannel(verseDmChannel);
};
```

**RLS note**: Realtime subscriptions respect RLS. Users can only receive events for threads they're members of. The RLS policies are already applied.

### How to Wire VC Buttons

```javascript
// Start call from thread
const startCall = async (threadId) => {
  const res = await axios.post('/rora/main/calls/create', {
    scope: 'main', threadId, mode: 'vc'
  });
  if (res.data.isExisting) {
    // Join existing call
    await joinCall(res.data.session.id);
  } else {
    // Wait for others to join
    showCallUI(res.data.session);
  }
};

// Join call
const joinCall = async (sessionId) => {
  const res = await axios.post('/rora/main/calls/join', { sessionId });
  const tokenRes = await axios.post('/rora/main/calls/token', { sessionId });
  // When provider is configured, tokenRes.data.token will have the join credentials
};

// Check for active call in thread
const checkActiveCall = async (threadId) => {
  const res = await axios.get('/rora/main/calls/active', { params: { threadId } });
  if (res.data.activeCall) {
    showJoinCallBanner(res.data.activeCall);
  }
};

// End call
const endCall = async (sessionId) => {
  await axios.post('/rora/main/calls/end', { sessionId });
};
```

**Provider note**: The `/calls/token` endpoint currently returns `status: "provider_not_configured"`. When a provider (LiveKit recommended) is integrated, update `callService.js` to generate real provider tokens.

---

## What Is NOT Implemented (Labeled Clearly)

1. **Frontend Look Into chat UI** — Codex handoff above
2. **verseNav query param parsing** for `surface`/`threadId` — Codex task (code snippet provided)
3. **VC provider integration** — Token generation returns placeholder; needs LiveKit or similar
4. **Supabase Realtime publication config** — Tables need to be added to Supabase Realtime publication in dashboard (Settings > Database > Replication)
5. **Read-all endpoint** — Contract-ready (iterate threads + update last_read_at) but not implemented
6. **Message editing/deletion** — Not in scope for this pass
7. **Typing indicators** — Not in scope
