# Rora Main Redesign — Light Backend Prep Pass Report

## 1. Saved Content Work

**DB Table:** `saved_content`
- Columns: id, user_id, content_id, content_type, source_verse_key, source_subaccount_id, title_snapshot, media_snapshot, author_username, author_pfp, nav_target (JSONB), saved_at
- Unique constraint: (user_id, content_id, content_type) — prevents duplicate saves
- Indexes: user + saved_at descending, user + content lookup

**Service:** `roraArch/services/savedContentService.js`
- `toggleSave(req, res)` — Save/unsave with normalized identity + display snapshot
- `getSavedContent(req, res)` — Paginated fetch (before cursor)
- `checkSaved(req, res)` — Batch check via query param (comma-separated)
- `checkSavedBatch(userId, items)` — Internal batch check (used by content delivery)
- `getSavedContentForProfile(userId, opts)` — Profile-facing fetch (caller verifies privacy)

**Endpoints:**
| Method | Route | Purpose |
|--------|-------|---------|
| POST | `/rora/main/saved/toggle` | Save/unsave content |
| GET | `/rora/main/saved` | Fetch saved items (paginated) |
| GET | `/rora/main/saved/check` | Check saved status for items |

---

## 2. Friends Corner Contract Work

**DB Table:** `friend_content_seen`
- Columns: user_id, friend_id, last_seen_post_id, last_seen_at
- PK: (user_id, friend_id) — one row per viewer→friend pair
- High-water mark pattern: `last_seen_post_id` tracks the highest post ID the viewer has seen from this friend

**Service:** `roraArch/services/friendsCornerService.js`
- `getFriendsCorner(req, res)` — Returns all friends with:
  - `userId`, `username`, `profilePicture`, `presenceStatus` (null, filled by presence)
  - `unseenCount` — Posts newer than last_seen_post_id
  - `latestActivity` — { postId, text, mediaUrl, type, createdAt }
  - `hasPosted` — boolean (for empty state: "hasn't posted anything")
  - Sorted: unseen first (count desc), then alphabetical
- `getFriendPosts(req, res)` — Paginated Main-native posts from a specific friend (for expanded view). Verifies friendship first.
- `markFriendSeen(req, res)` — Updates high-water mark for a friend

**Endpoints:**
| Method | Route | Purpose |
|--------|-------|---------|
| GET | `/rora/main/friends-corner` | Full friends corner data |
| GET | `/rora/main/friends-corner/:friendId/posts` | Friend's Main posts (paginated) |
| POST | `/rora/main/friends-corner/:friendId/seen` | Mark friend content seen |

**Main-native only:** Queries `rora_posts` where `verse_type IS NULL` — no verse content leaks into this surface.

---

## 3. Joined-Verse Packet Tightening

**New fields added to `PacketMeta`:**
- `cursor` — Pagination cursor value (equals `createdAt`, used as `before` param for next page)
- `isSaved` — Whether the viewer has saved this content (resolved via batch check)
- `authorUserId` — User ID of the content author (for friend checks, profile links)

**New top-level field on packet:**
- `renderHints` — Resolved renderer info: `{ rendererId, useVerseFontClass, useVerseAccent, showVerseAttribution }`

**Updated actions:**
- Save action now included with `endpoint: "/rora/main/saved/toggle"` and `active: isSaved`
- Share action added (`key: "share"`, `icon: "Share2"`)
- All action endpoints made explicit for the UI pass

**Updated stats:**
- Added `shareCount` and `saveCount` to stats object

**Updated nav target:**
- Added `verseId` to params for full verse identification

**Content delivery service changes:**
- Now calls `checkSavedBatch()` to resolve saved status for all packets in one query
- Now calls `resolveRenderer()` to attach render hints from the registry
- Response now includes `nextCursor` field for pagination

**Frontend contentPacket.js new helpers:**
- `isSaved(packet)` — Check saved state
- `getCursor(packet)` — Get pagination cursor
- `getSaveAction(packet)` — Extract save action
- `getRenderHints(packet)` — Get render hints
- `buildSavePayload(packet)` — Build POST body for `/saved/toggle` from a packet

---

## 4. Browse-Mode Stats Work

**New functions in `verseMetadataRegistry.js`:**

`getBrowseStats(verseKey)` returns:
| Field | Source | Description |
|-------|--------|-------------|
| `verseKey` | verse_metadata | Verse identifier |
| `displayName` | verse_metadata | Display name |
| `description` | verse_metadata | Full description |
| `tagline` | verse_metadata.browse_metadata | Short browse tagline |
| `category` | verse_metadata.browse_metadata | Category label |
| `status` | verse_metadata | active/beta/coming_soon |
| `likeCount` | verse_metadata | Public likes |
| `memberCount` | verse_metadata | Active members |
| `recentPostCount` | rora_posts (7-day window) | Posts in last week |
| `activeUserCount` | verse_feed_events (7-day window) | Unique active users last week |
| `heroImageUrl` | verse_metadata + fallback | Hero image with fallback |
| `heroBackgroundUrl` | verse_metadata + fallback | Hero background with fallback |
| `iconUrl` | verse_metadata + fallback | Icon with fallback |
| `fontClass` | verse_metadata | Font/style class |
| `accentColor` | verse_metadata | Accent color |
| `fallbackConfig` | verse_metadata | Fallback asset config |

`getAllBrowseStats()` — Returns browse stats for all active/beta verses.

**Endpoints:**
| Method | Route | Purpose |
|--------|-------|---------|
| GET | `/rora/main/verses/browse-stats` | All verse browse stats |
| GET | `/rora/main/verses/browse-stats/:verseKey` | Single verse browse stats |

No new DB tables — computed from existing `rora_posts` and `verse_feed_events` with 7-day windows.

---

## 5. New Endpoints / Tables / Contracts Summary

**New DB Tables (2):**
- `saved_content` — Normalized saved content with display snapshots
- `friend_content_seen` — Seen high-water marks for friend activity

**New Services (2):**
- `savedContentService.js` — 5 exports
- `friendsCornerService.js` — 3 exports

**New/Updated Contract Fields:**
- `contentPacket.js` — Added `cursor`, `isSaved`, `authorUserId`, `renderHints`
- `verseMetadataRegistry.js` — Added `getBrowseStats()`, `getAllBrowseStats()`

**New API Endpoints (8):**
- 3 saved content endpoints
- 3 friends corner endpoints
- 2 browse stats endpoints

**Frontend Contract Updates:**
- `contentPacket.js` — 5 new helper functions

---

## 6. Confidence Checks

**File:** `roraArch/contracts/__checks__.js`

**23 pure contract checks (all passing):**
- Content packet: PACKET_TYPES, RENDER_VARIANTS, cursor, isSaved, authorUserId, renderHints, save action, nav target, validatePacket
- Renderer registry: fallback resolution, verse-specific resolution, listing
- State panel registry: aesthetics panels, verse keys, badgeable panels
- Profile privacy: viewer relation (self/friend/outsider), field visibility rules
- Look Into: summary shape, sort ordering

**1 skippable wiring check** (requires SUPABASE_URL): service import validation

---

## 7. What the Later Codex Pass Can Now Consume

### Joined-Verse Feed
- `GET /feed/joined-verses?limit=30&before=<cursor>` returns packets with save status, render hints, pagination cursor, friend tagging
- Frontend `contentPacket.js` has `sortPackets()`, `buildSavePayload()`, `getCursor()`, `getRenderHints()`
- Renderer registry resolves correct card component per verse

### Friends Corner
- `GET /friends-corner` returns friend rows with unseen counts, latest activity, empty state flag
- `GET /friends-corner/:id/posts?limit=20&before=<cursor>` for expandable older content
- `POST /friends-corner/:id/seen` to mark content seen
- Main-native only — no verse content pollution

### Saved Content
- `POST /saved/toggle` with content identity + display snapshot
- `GET /saved?limit=30&before=<cursor>` for profile saved surface
- `GET /saved/check?ids=...` for batch status checks
- Works for both Main-native and verse-origin content

### Browse Mode
- `GET /verses/browse-stats` returns all verse stats with real metrics
- `GET /verses/browse-stats/:verseKey` for single verse detail
- Includes computed `recentPostCount` and `activeUserCount` from real data

---

## 8. Intentionally Deferred

| Area | Reason |
|------|--------|
| Saved content categories/folders | Beyond V1 scope |
| Friends Corner presence integration | Presence heartbeat exists but not wired into corner response |
| Friends Corner date grouping on backend | Frontend can group by createdAt date |
| Browse stats caching | Current computation is fast enough for V1 |
| Real-time unseen count updates | Would need WebSocket; high-water mark pattern sufficient for V1 |
| Saved content search/filter | Beyond V1 scope |
