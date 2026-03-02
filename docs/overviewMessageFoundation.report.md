# Overview/Message Heavy Foundation Pass — Implementation Report

## Summary

Completed the missing backend foundations for Overview polling, panel data loading, subaccount content browsing, notification aggregation, and Main-side verse message reply. 6 new endpoints, 6 new files, 3 modified files. No DB schema changes.

---

## 1. Polling Orchestration Foundation

**Endpoint:** `GET /rora/main/overview/poll`
**Service:** `roraArch/services/overviewService.js`
**Contract:** `roraArch/contracts/overviewPollingContract.js`

Single aggregated endpoint returns everything Overview needs per poll cycle:
- Full cockpit state (visible/overflow/deactivated slots)
- Per-subaccount badge summaries (activity unread + message unread + total + signal hint)
- Active panel data (if subaccount + panel selected)
- Main DM unread count

Query params: `selectedSubId`, `selectedPanelKey`

Polling constants defined in frontend contract: 30s active, 90s idle.

---

## 2. New/Updated Endpoints for Overview Live State

| # | Method | Path | Purpose |
|---|--------|------|---------|
| 1 | GET | `/overview/poll` | Aggregated cockpit + badges + panel data |
| 2 | GET | `/overview/panel-data/:verseKey/:panelKey` | Direct panel data loading |
| 3 | GET | `/overview/subaccount/:subaccountId/content` | Browse own subaccount content |
| 4 | GET | `/overview/subaccount/:subaccountId/profile` | Subaccount profile from Main |
| 5 | POST | `/messages/verse-reply` | Reply to verse DM from Main |
| 6 | GET | `/messages/verse-thread/:threadId` | Preview verse DM thread |

All routes behind `requireAuth` middleware.

---

## 3. Panel-Specific Data Loading Pipeline

**Service:** `overviewService.js` — `loadPanelData()` + `PANEL_RESOLVERS` map

Panel data loading dispatches by `dataSourceKey` from the statePanelRegistry:

| dataSourceKey | Resolver | Source |
|---------------|----------|--------|
| `verse.feed.recent` | `listSubAccountPosts()` | verseModel — rora_posts |
| `verse.messaging.summary` | `getDmMemberThreadIds()` + `getDmThreadsByIds()` | verseModel — dm_threads/members |
| `verse.activity.recent` | `listActivities()` + `countUnreadActivities()` | verseModel — verse_activity_events |
| `verse.boards.list` | `listPublicBoardsBySubAccIds()` | verseModel — verse_boards |

Every resolver is gated by `verseCapabilityGate.getCapability()`. Unresolvable panels return `{ loaded: false, capability: "unavailable" }`.

Standalone endpoint: `GET /overview/panel-data/:verseKey/:panelKey?subaccountId=N` for panel switching without full poll.

---

## 4. Own-Subaccount Browsing Support

**Service:** `roraArch/services/subaccountContentService.js`

Two endpoints:
- `GET /overview/subaccount/:subaccountId/content?contentType=posts|boards|activity&limit=20&offset=0`
- `GET /overview/subaccount/:subaccountId/profile`

Content endpoint validates ownership, checks capability gate, and dispatches to the same verseModel functions. Returns normalized: `{ contentType, verseKey, items, hasMore, capability }`.

Profile endpoint returns subaccount profiledata merged with verse metadata (name, accent, icon).

---

## 5. Activity/Notification Aggregation

**Function:** `computeBadges()` in overviewService.js

Per-subaccount badge computation:
- **Activity unread:** `countUnreadActivities()` from verse_activity_events (is_read = false)
- **Message unread:** Approximated from dm_threads where last_sender is not self (same pattern as lookIntoService)
- **Signal hint:** "none" (0), "dot" (1-3), "count" (4+)

Badges attached to every cockpit slot in the poll response. Deactivated slots get zero badges.

Badge computation uses `Promise.allSettled` for resilience — one subaccount failing doesn't block others.

---

## 6. Main-Side Verse Reply Bridge

**Service:** `roraArch/services/verseBridgeService.js`

### Reply: `POST /messages/verse-reply`
- Body: `{ verseKey, threadId, content, mediaUrl?, mediaType? }`
- Validates: session auth → subaccount ownership → capability gate → thread membership
- Executes: `insertDmMessage()` → `touchDmThread()` → `upsertDmMessageActivity()` for other members
- Activity creation is best-effort (non-blocking)
- Returns: `{ success, messageId, threadId, sentAt }`

### Preview: `GET /messages/verse-thread/:threadId?verseKey=aesthetics&limit=20`
- Read-only thread preview with sender profiles
- Validates ownership + thread membership
- Returns messages in chronological order + thread metadata + selfSubaccountId

---

## 7. Aesthetic Verse — Strongest Implementation

Aesthetic Verse has **"full" capability** for:
- `verse.feed.recent` — Real posts from rora_posts
- `verse.messaging.summary` — Real DM thread summaries
- `verse.activity.recent` — Real activity events with read/unread
- `verse.boards.list` — Real board listings
- `verse.messaging.reply` — Full reply path
- `verse.thread.preview` — Full thread preview

Only `verse.tracker.summary` is "unavailable" (aesthetic tracker data not yet wired for Main-side consumption).

---

## 8. Fallback/Capability-Gated for Unfinished Verses

**Contract:** `roraArch/contracts/verseCapabilityGate.js`

| Verse | feed | messaging | activity | boards | reply | preview |
|-------|------|-----------|----------|--------|-------|---------|
| aesthetics | full | full | full | full | full | full |
| anime | partial | partial | partial | — | — | — |
| tech | partial | partial | partial | — | — | — |
| car | partial | partial | partial | — | — | — |

"partial" means the DB query executes but data may be sparse. "unavailable" short-circuits before any DB call with a clean response.

Verse-specific panel dataSourceKeys (watchlist, projects, discussions, discovery, spotlight, art, tracker) all gate to "unavailable" for their respective verses.

---

## 9. What Codex Can Now Consume

### In Overview:
- Poll `GET /overview/poll` every 30s with `selectedSubId` + `selectedPanelKey`
- Response has cockpit slots with `.badges` on each slot
- Response has `.activePanelData` with real data for the selected panel
- Use `extractBadgeTotal(slot)` and `getBadgeSignal(slot)` from frontend contract
- Use `isPanelLoaded(slice)` and `isPanelUnavailable(slice)` for panel state
- For content browsing: `GET /overview/subaccount/:id/content?contentType=posts`
- For profile display: `GET /overview/subaccount/:id/profile`

### In Messages / Look Into:
- Preview verse thread: `GET /messages/verse-thread/:threadId?verseKey=aesthetics`
- Reply to verse thread: `POST /messages/verse-reply` with `{ verseKey, threadId, content }`
- Response includes `messageId` + `sentAt` for optimistic UI updates

---

## 10. Intentionally Deferred

- **Aesthetic tracker panel data** — Tracker computation is deep (dual-layer core/lately) and not yet wired for Main-side consumption. Deferred to tracker-specific pass.
- **Verse-specific panel data** for anime/tech/car (watchlist, projects, discussions, discovery, spotlight, fan art) — DB tables exist but data pipelines not populated. Capability-gated as "unavailable".
- **Read-tracking for verse DMs** — verse dm_members has no `last_read_at` column; unread approximation uses "last sender is not self" heuristic (same as lookIntoService).
- **Media upload in verse reply** — `mediaUrl` field accepted but upload must happen client-side first (Supabase Storage). No server-side upload path added for the bridge.
- **Real-time push** — All polling-based. No websocket infrastructure added.

---

## Files Created

| File | Purpose |
|------|---------|
| `roraArch/contracts/verseCapabilityGate.js` | Per-verse capability declarations |
| `roraArch/contracts/overviewPollingContract.js` | Polling payload shapes + builders |
| `roraArch/services/overviewService.js` | Overview polling orchestration |
| `roraArch/services/subaccountContentService.js` | Subaccount content browsing |
| `roraArch/services/verseBridgeService.js` | Verse message reply bridge |
| `rora-frontend/src/main/contracts/overviewPolling.js` | Frontend polling helpers |

## Files Modified

| File | Changes |
|------|---------|
| `roraArch/mainController.js` | +3 imports, +6 route registrations |
| `roraArch/contracts/index.js` | +2 exports |
| `rora-frontend/src/main/contracts/index.js` | +1 export |
