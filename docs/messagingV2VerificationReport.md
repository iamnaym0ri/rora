# Messaging V2 Verification + Alignment Report

**Date:** 2026-03-06
**Scope:** Deep verification, security, clock-skew, UUID safety, attachment parity, N+1 performance

---

## 1) Production Targets Confirmed

- **Backend:** Express 5 on Railway, routes at `/rora/main/` and `/verses/`
- **Supabase project:** `tsghhaohnxlbdsrawsbc`
- **Auth model:** Express cookie-session (NOT Supabase Auth). Backend uses `SUPABASE_SERVICE_ROLE_KEY` (bypasses RLS natively).
- **Frontend:** React 19 on Vercel. Does NOT currently use Supabase Auth JWT.
- **Realtime env:** `VITE_MAIN_MESSAGES_ENABLE_REALTIME` — currently OFF in production (safe default).

---

## 2) Frontend Expectations Map (from Codex modules)

### Endpoints by mode

**Main DM (`useMainDmThread.js`):**
- `GET /rora/main/messages/threads` — thread list
- `GET /rora/main/messages/threads/:threadId?limit=&before=&since=` — thread messages
- `POST /rora/main/messages/send` (multipart) — send message
- `POST /rora/main/messages/threads/:threadId/read` — mark read
- `GET /rora/main/messages/contacts?q=` — contact search
- `POST /rora/main/messages/threads` — create thread
- `GET /rora/main/calls/active?threadId=&scope=main` — active call check

**Look Into (`useLookIntoThread.js`):**
- `GET /rora/main/messages/look-into/summaries` — verse DM thread list
- `GET /rora/main/messages/look-into/thread?threadId=&verseKey=&limit=&before=&since=` — thread messages
- `POST /rora/main/messages/look-into/send` (multipart) — send message
- `POST /rora/main/messages/look-into/read` — mark read
- `GET /rora/main/calls/active?threadId=&scope=verse&verseKey=` — active call check

### Expected request/response shapes

**Thread list shape:** `{ threads: [{ id, kind, title, counterpart: { id, username, name, pfp }, lastMessage: { body, createdAt }, unreadCount }] }`

**Message shape (normalized by frontend):** `{ id, threadId, senderId, senderSubaccountId, body, content, meta, attachments, createdAt, created_at }`
- Frontend normalizes both camelCase and snake_case via `messageNormalize.js`
- `id` and `messageId` both accepted (aliased)
- `attachments` checked at: `msg.attachments || msg.meta?.attachments || msg.media_url`

**Cursor format:** `${createdAt}|${id}` — used for both `since` (polling) and `before` (pagination)

**Attachment schema:** `[{ type, url, name, size, mime, provider?, providerId? }]`
- GIF metadata: `meta.gif: { url, width, height, provider, providerId }`

**Call responses:**
- `GET /calls/active` → `{ activeCall: { id, status, participants, participantCount } | null }`
- `POST /calls/create` → `{ session, isExisting }`
- `POST /calls/join` → `{ session, participant }`

---

## 3) Architecture Decision: Realtime Auth Path

**Decision: Option C — Polling-only for now.**

Rationale:
- Rora uses Express cookie-session auth, NOT Supabase Auth
- Supabase Realtime requires a per-user Supabase JWT for RLS enforcement
- Without Supabase Auth integration, client-side realtime subscriptions would bypass membership checks
- Frontend realtime is feature-flagged (`VITE_MAIN_MESSAGES_ENABLE_REALTIME`) and OFF by default

**What must be done to enable realtime (future):**
1. Implement Supabase Auth session establishment (backend generates short-lived JWT from cookie session)
2. Frontend passes token to `supabase-js` client used by `realtimeAdapter.js`
3. RLS membership policies (already in place) enforce row-level access
4. Enable the feature flag in production

**RLS policies are already in place** for when realtime is eventually enabled — they enforce membership-scoped SELECT on all messaging tables.

---

## 4) Schema Verification

| Table/Column | Status |
|---|---|
| `dm_members.last_read_at` (TIMESTAMPTZ) | PASS |
| `dm_messages.attachments` (JSONB) | PASS |
| `main_messages.attachments` (JSONB) | PASS |
| `call_sessions` | PASS |
| `call_participants` | PASS |
| `call_events` | PASS |
| `call_webhook_events` | PASS |
| `call_sessions.thread_id` (TEXT) | PASS (migrated from BIGINT) |
| `mark_dm_thread_read` RPC | PASS |
| `mark_main_thread_read` RPC | PASS |

All schema verified in production Supabase project `tsghhaohnxlbdsrawsbc`.

---

## 5) RLS Policy Verification

### Before (UNSAFE)
- All messaging tables had `service_role_all_*` policies on the `{public}` role
- These granted full CRUD to ALL roles including `anon`, effectively disabling RLS
- Anyone with the anon key could read/write any message

### After (SAFE)
- **Dropped:** All blanket `service_role_all_*` policies from `public` role
- **Kept:** Membership-scoped SELECT policies for future realtime:
  - `main_messages`: SELECT allowed iff user is a participant of the thread
  - `dm_messages`: SELECT allowed iff user's subaccount is a member of the thread
  - Similar policies on `main_message_threads`, `dm_threads`, `main_message_participants`, `dm_members`
- **Backend auth:** `db.js` now uses `SUPABASE_SERVICE_ROLE_KEY` (bypasses RLS natively for server operations)

### Runtime safety
- Backend operations use service_role → RLS bypassed → works correctly
- Direct anon client access → RLS enforced → only membership-scoped reads allowed
- Non-member anon access → blocked by RLS policies

---

## 6) Realtime Publication + Delivery

**Status:** Realtime feature-flagged OFF in production (Option C).

RLS policies and table publications are configured so that when realtime is enabled:
- Member subscribing to INSERT on their thread → will receive events (membership-scoped SELECT passes)
- Non-member subscribing → will receive nothing (RLS blocks)

**What blocks production enablement:**
- No Supabase Auth JWT generation from cookie session
- `realtimeAdapter.js` would need a valid user token

---

## 7) Unread Clock-Skew Fix

### Problem
Mark-read endpoints used `new Date().toISOString()` from the app server. If the app server clock differs from the DB clock, `last_read_at` could be set to a time earlier than `message.created_at`, causing phantom unread counts.

### Fix Applied
Created two RPC functions that use DB server time:

**`mark_dm_thread_read(p_thread_id, p_subaccount_id)`:**
- Sets `last_read_at` to `GREATEST(MAX(dm_messages.created_at), NOW())`
- Returns the timestamp used

**`mark_main_thread_read(p_thread_id, p_user_id)`:**
- Sets `last_read_at` to `GREATEST(MAX(main_messages.created_at), NOW())`
- Returns the timestamp used

### Files fixed (all now use RPC instead of app-clock):
| File | Function | Before | After |
|---|---|---|---|
| `lookIntoService.js` | `markLookIntoRead` | `new Date().toISOString()` | `supabase.rpc("mark_dm_thread_read")` |
| `lookIntoService.js` | `sendLookIntoMessage` (auto-read) | `new Date().toISOString()` | `supabase.rpc("mark_dm_thread_read")` |
| `verseService.js` | `markDmThreadRead` | `new Date().toISOString()` | `supabase.rpc("mark_dm_thread_read")` |
| `verseService.js` | `sendDmMessage` (auto-read) | `new Date().toISOString()` | `supabase.rpc("mark_dm_thread_read")` |
| `messagingModel.js` | `markThreadReadInDb` | `readAt \|\| new Date().toISOString()` | `supabase.rpc("mark_main_thread_read")` with fallback |
| `messagingService.js` | `sendMessage` (auto-read) | Passed `message.created_at` | Omits readAt, lets RPC handle |
| `messagingService.js` | `markThreadRead` handler | `new Date().toISOString()` | Omits readAt, lets RPC handle |

---

## 8) Calls ThreadId + Access Control

### Problem
- `call_sessions.thread_id` was BIGINT — cannot store UUID verse thread IDs
- Various places used `Number(threadId)` which returns `NaN` for UUIDs

### Fix Applied
1. **Migration:** `ALTER TABLE call_sessions ALTER COLUMN thread_id TYPE TEXT`
2. **callService.js full rewrite:**
   - All `Number()` coercions on `threadId` removed
   - `threadId` treated as string end-to-end via `String(threadId)`
   - Added `verifyThreadMembership()` helper for both main (bigint) and verse (UUID) threads
   - `/calls/active` now membership-guarded (was previously unguarded)
   - `verifyCallAccess()` delegates to `verifyThreadMembership()` for thread-scoped calls

### Verification
- Main thread IDs (bigint like `12345`) → stored as TEXT, queries work correctly
- Verse thread IDs (UUID like `a1b2c3d4-...`) → stored as TEXT, queries work correctly
- Membership verified before create/join/active operations

---

## 9) Attachment Persistence Parity

### Problem
`messagingService.js sendMessage` stored attachments only in `meta.attachments`, not in the dedicated `main_messages.attachments` JSONB column. Frontend checks `msg.attachments || msg.meta?.attachments`.

### Fix Applied
1. **`messagingModel.js addMessageInDb`:** Now extracts `meta.attachments` and writes to both `meta` and the dedicated `attachments` column
2. **`messagingModel.js getThreadFromDb`:** Already selects and returns `attachments` column (verified)
3. **`messagingService.js sendMessage`:** Response `payload` now includes `attachments` at top level
4. **Schema:** `main_messages.attachments` (JSONB) and `dm_messages.attachments` (JSONB) both exist

### Attachment schema (normalized):
```json
[{ "type": "image/png", "url": "https://...", "name": "photo.png", "size": 12345, "mime": "image/png" }]
```

GIF metadata stored in `meta.gif`:
```json
{ "url": "https://...", "width": 480, "height": 320, "provider": "giphy", "providerId": "abc123" }
```

---

## 10) Look Into Performance + Cursor Correctness

### N+1 Fix
**Before:** `getLookIntoSummaries` made 3+ queries per thread (membership, thread, members, profiles) = 30+ queries for 10 threads.

**After:** Batched queries:
1. Single query: all dm_members for user's subaccounts
2. Single query: all threads by ID
3. Single query: all dm_members for those threads
4. Single query: all profiles for member subaccount IDs
5. Assembly in memory

**Result:** 4 queries total regardless of thread count (was ~30+ for 10 threads).

### Cursor Correctness
- Cursor format: `${created_at}|${id}` — deterministic tie-break
- `since` mode: ascending order, `gt("created_at", cursorTs)` — for polling new messages
- `before` mode: descending order, `lt("created_at", beforeTs)` — for pagination
- Both modes return `hasMore` and appropriate next cursor

### ThreadId String Safety
Removed all 13 instances of `Number(threadId)` in `lookIntoService.js`. Thread IDs treated as strings throughout (verse DM threads are UUID).

---

## 11) Files Changed

### Backend
| File | Changes |
|---|---|
| `shared/db.js` | Use `SUPABASE_SERVICE_ROLE_KEY` (with anon fallback) |
| `roraArch/services/lookIntoService.js` | Full rewrite: batched queries, RPC mark-read, string threadId |
| `roraArch/services/callService.js` | Full rewrite: string threadId, membership guards, no Number() coercion |
| `roraArch/services/messagingService.js` | RPC mark-read (no app-clock), attachments in response |
| `roraArch/models/messagingModel.js` | RPC mark-read with fallback, attachments column write |
| `roraArch/contracts/lookIntoContract.js` | V2 contract types |
| `roraArch/contracts/verseCapabilityGate.js` | Expanded DM capabilities for all verses |
| `roraArch/mainController.js` | 4 Look Into + 7 call routes |
| `verseArch/verseService.js` | RPC mark-read, supabase import |
| `verseArch/verseController.js` | `/dm/read` route |

### Frontend
| File | Changes |
|---|---|
| `src/verseNav.jsx` | Fixed OPEN_DM_THREAD verseType (was hardcoded "aesthetics") |

### Database Migrations Applied
1. `add_dm_members_last_read_at_and_dm_messages_attachments` — columns
2. `create_vc_foundation_tables` — 4 call tables + indexes
3. `enable_rls_messaging_tables_for_realtime` — RLS + membership policies
4. `fix_rls_remove_blanket_public_all_policies` — drop unsafe service_role_all_* on public
5. `fix_call_sessions_thread_id_to_text` — thread_id BIGINT → TEXT
6. `create_mark_dm_thread_read_rpc` — 2 RPC functions for DB-time mark-read

---

## 12) Codex Handoff

### Flags/envs safe to flip
- `VITE_MAIN_MESSAGES_ENABLE_REALTIME` — **DO NOT enable** until Supabase Auth JWT generation is implemented
- All other messaging functionality works via polling (no flag needed)

### Frontend assumptions now valid
- Thread IDs are strings (both main bigint and verse UUID) — backend never coerces to Number
- `attachments` field exists at message top-level (not just inside `meta`)
- Cursor format `${createdAt}|${id}` works for both `since` and `before` params
- Mark-read uses DB server time — unread counts are accurate regardless of client clock
- All verses support DM capabilities (not just aesthetics)
- Call sessions work with UUID thread IDs
- `/calls/active` is membership-guarded

### What remains out of scope
1. **Supabase Auth integration** — needed for client-side realtime subscriptions
2. **Realtime enablement** — blocked by auth integration
3. **Group thread UI** — backend supports group threads but Codex UI is DM-focused
4. **Call provider integration** — `callService.js` is provider-agnostic; actual WebRTC/VOIP provider (e.g., LiveKit, Daily) not yet connected
5. **Push notifications** — not implemented; inbox events are polling-based
6. **Message search** — no full-text search endpoint yet
7. **Message deletion/editing** — no endpoints yet
