# Profile Display Bar Infrastructure V1 — Report

**Date:** 2026-03-09
**Scope:** Backend + DB foundations for 3-card Profile Display Bar

---

## 1) Reuse Map

| Component | Reused? | Notes |
|---|---|---|
| Realtime token bridge | **Yes** | `realtimeTokenService.js` — existing `GET /rora/main/realtime/token`, mints JWT with `app_user_id` claim. No changes needed. |
| `get_app_user_id()` SQL function | **Yes** | Already exists, used in all new RLS policies. |
| Presence system | **Yes** | `presenceContract.js` — heartbeat, getPresence, getPresenceBatch. Unchanged. |
| Verse event ingestion | **Yes, extended** | `verseEventService.recordEvent()` — added side-write to `user_verse_activity_events` + friend fan-out on enter/return events. |
| Block model | **Yes** | `blockModel.getBidirectionalBlockedIds()` — used in friend activity fan-out filtering. |
| Profile privacy contract | **Yes, extended** | Added `verse_activity_visibility` and `connector_activity_visibility` keys + privacy gates in `buildAggregatedProfile()`. |
| Connector contract | **Yes** | Existing `connectorContract.js` for catalog, link/unlink, activity recording. Token columns added to DB. |
| Supabase service_role writes | **Yes** | All new tables written via service_role (bypass RLS). |
| Profile endpoint | **Yes, extended** | `GET /rora/main/profile/:userId` now loads new activity data in parallel. |

---

## 2) DB Migrations Applied

### New Tables

**`user_verse_activity_events`** (Card 1)
| Column | Type | Notes |
|---|---|---|
| id | BIGSERIAL PK | |
| user_id | BIGINT NOT NULL | |
| verse_key | TEXT NOT NULL | |
| event_type | TEXT NOT NULL | CHECK: enter_verse, leave_verse, dwell_ping, action, visit |
| surface | TEXT | nullable |
| context | JSONB | default `{}` |
| created_at | TIMESTAMPTZ | default `now()` |

Indexes: `(user_id, created_at DESC)`, `(user_id, verse_key)`
RLS: enabled, owner SELECT via `get_app_user_id()`
Realtime: added to `supabase_realtime` publication

**`friend_activity_events`** (Card 3)
| Column | Type | Notes |
|---|---|---|
| id | BIGSERIAL PK | |
| friend_user_id | BIGINT NOT NULL | viewer who sees event |
| actor_user_id | BIGINT NOT NULL | user who performed action |
| event_type | TEXT NOT NULL | CHECK: friend_entered_verse, friend_posted_main_content, friend_updated_profile, friend_joined_verse |
| payload | JSONB | default `{}` |
| created_at | TIMESTAMPTZ | default `now()` |

Indexes: `(friend_user_id, created_at DESC)`, `(actor_user_id, created_at DESC)`
RLS: enabled, viewer SELECT via `get_app_user_id()`
Realtime: added to `supabase_realtime` publication

### Altered Tables

**`user_connectors`** — added columns:
- `access_token_enc TEXT` — AES-256-GCM encrypted access token
- `refresh_token_enc TEXT` — AES-256-GCM encrypted refresh token
- `scopes TEXT` — OAuth scopes
- `token_expires_at TIMESTAMPTZ` — token expiry
- `updated_at TIMESTAMPTZ DEFAULT now()`

RLS enabled on `user_connectors` + `connector_activity` with owner-only SELECT policies.
`connector_activity` added to `supabase_realtime` publication.

---

## 3) New Endpoints Added

### Spotify OAuth (Card 2)
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/rora/main/connectors/spotify/start` | session | Returns `{ authUrl, state }` for OAuth redirect |
| GET | `/rora/main/connectors/spotify/callback` | session | Exchanges code for tokens, stores encrypted, returns `{ message, externalUsername }` |
| POST | `/rora/main/connectors/spotify/disconnect` | session | Revokes status, clears tokens |

### Existing endpoints unchanged
- `GET /rora/main/realtime/token` — reused as-is
- `GET /rora/main/profile/:userId` — extended with new activity fields (see section 5)

---

## 4) Realtime Subscription Targets

| Table | RLS Policy | Subscription Filter |
|---|---|---|
| `user_verse_activity_events` | `user_id = get_app_user_id()` | Owner subscribes to own events |
| `friend_activity_events` | `friend_user_id = get_app_user_id()` | Viewer subscribes filtered to self |
| `connector_activity` | `user_id = get_app_user_id()` | Owner subscribes to own activity |

All use the existing token bridge JWT with `app_user_id` claim.

---

## 5) Card 1: Verse Activity — Ingestion + Summary

### Ingestion hooks
- `verseEventService.recordEvent()` now calls `verseActivityService.recordProfileActivitySafe()` as fire-and-forget
- Maps verse events: `enter`/`return` → `enter_verse`, `dwell` → `dwell_ping` (rate-limited 60s), `click` → `action`, `join`/`impression` → `visit`

### Profile payload example (new `activity.verseActivity`)
```json
{
  "activeNow": [
    { "verseKey": "aesthetics", "lastActiveAt": "2026-03-09T14:30:00Z" }
  ],
  "todayTimeline": [
    { "verseKey": "aesthetics", "eventType": "enter_verse", "createdAt": "2026-03-09T14:30:00Z", "surface": "versesHub" },
    { "verseKey": "tech", "eventType": "visit", "createdAt": "2026-03-09T12:15:00Z", "surface": "overview" }
  ],
  "countsByVerse": { "aesthetics": 5, "tech": 2 },
  "lastEventAt": "2026-03-09T14:30:00Z",
  "recentActivity": [
    { "verseKey": "aesthetics", "lastEventAt": "2026-03-09T14:30:00Z", "eventCount": 5 }
  ]
}
```

### Legacy compatibility
- `activity.verseActivityLegacy` — old subaccount-row-based shape preserved
- `activity.verseActivity.recentActivity` — same shape as legacy for smooth migration

---

## 6) Card 3: Friend Activity — Fan-out + Stream

### Event fan-out logic
1. Actor performs action (enter verse, post content, update profile)
2. `friendActivityService.emitFriendActivity()` is called fire-and-forget
3. Service fetches actor's friend list
4. Filters out: users with bidirectional blocks, users excluded by actor's `friends_activity_visibility` privacy setting
5. Writes one row per eligible friend to `friend_activity_events`

### Hook points wired
| Trigger | Hook Location | Event Type |
|---|---|---|
| Verse enter/return | `verseEventService.recordEvent()` | `friend_entered_verse` |
| Post/tweet creation | `mainContentService.createContent()` | `friend_posted_main_content` |
| Profile update (pfp/bio/banner) | `identityService.updateProfile()` | `friend_updated_profile` |

### Profile payload example (new `activity.friendsActivity`)
```json
{
  "recentActivity": [
    {
      "actorUserId": 42,
      "username": "alice",
      "displayName": "Alice",
      "eventType": "friend_entered_verse",
      "action": "entered a verse",
      "detail": "Entered aesthetics",
      "payload": { "verseKey": "aesthetics" },
      "occurredAt": "2026-03-09T14:20:00Z"
    }
  ]
}
```

### Legacy compatibility
- `activity.friendsActivityLegacy` — old friend-posts-based shape preserved
- Card 3 only shown for `viewerRelation === "self"` (you see YOUR friends' activity on YOUR profile)

---

## 7) Card 2: Connector (Spotify) — OAuth + Poller

### OAuth flow
1. Frontend calls `GET /connectors/spotify/start` → receives `{ authUrl }`
2. Frontend redirects user to `authUrl`
3. Spotify redirects back to `SPOTIFY_REDIRECT_URI`
4. Frontend passes `code` + `state` to `GET /connectors/spotify/callback`
5. Backend exchanges code, encrypts tokens (AES-256-GCM), stores in `user_connectors`
6. Returns `{ message, externalUsername }`

### Token encryption
- Algorithm: AES-256-GCM
- Key: `CONNECTOR_TOKEN_ENC_KEY` env var (32 bytes / 64 hex chars)
- Storage format: `base64(iv):base64(tag):base64(ciphertext)`
- Never stored plaintext

### Poller script
- **File:** `scripts/pollSpotifyActivity.js`
- **Run as:** Railway cron service or `node scripts/pollSpotifyActivity.js`
- **Behavior:**
  1. Loads all `user_connectors` where `connector_type=spotify` and `status=linked`
  2. For each: refresh token if expired, call Spotify "currently playing" API
  3. Dedupe by trackId + isPlaying (skip if unchanged)
  4. Write `connector_activity` row with full track metadata
  5. End previous `now_playing` activity row

### Env vars required
| Var | Purpose | Required for |
|---|---|---|
| `SPOTIFY_CLIENT_ID` | Spotify app client ID | OAuth |
| `SPOTIFY_CLIENT_SECRET` | Spotify app client secret | OAuth + refresh |
| `SPOTIFY_REDIRECT_URI` | OAuth callback URL | OAuth |
| `CONNECTOR_TOKEN_ENC_KEY` | 32-byte hex AES key | Token encryption |

---

## 8) Risks / Limitations

1. **Spotify not active without credentials:** Card 2 is dormant until `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `SPOTIFY_REDIRECT_URI`, and `CONNECTOR_TOKEN_ENC_KEY` are set. UI should show "Connect Spotify" empty state.
2. **Friend activity event types limited:** V1 only covers verse-enter, post-create, profile-update. More types (like/comment/join) can be added later by calling `emitFriendActivity()` from those hooks.
3. **No retention cleanup yet:** `user_verse_activity_events` and `friend_activity_events` will grow unbounded. Recommend adding a scheduled cleanup (DELETE WHERE created_at < now() - interval '14 days') as a cron job.
4. **Fan-out cost:** Users with many friends will generate many `friend_activity_events` rows per action. For V1 this is acceptable; consider batching or capping at 500 friends if needed.
5. **Realtime RLS on existing tables:** Enabling RLS on `user_connectors` and `connector_activity` won't break existing backend code (uses service_role), but any future anon-key usage would be restricted.

---

## 9) Codex Handoff

### New JSON fields in profile payload

```
activity: {
  // Card 1 — NEW (event-based)
  verseActivity: {
    activeNow: [{ verseKey, lastActiveAt }],
    todayTimeline: [{ verseKey, eventType, createdAt, surface }],
    countsByVerse: { [verseKey]: count },
    lastEventAt: string | null,
    recentActivity: [{ verseKey, lastEventAt, eventCount }]  // legacy-compat shape
  },

  // Card 1 — LEGACY (keep reading until UI migrated)
  verseActivityLegacy: { recentActivity: [...] },

  // Card 2 — Connector activity (unchanged shape, now with detail)
  connectorActivity: {
    recentActivity: [{ connectorKey, connectorType, summary, occurredAt, detail }]
  },

  // Card 3 — NEW (fan-out stream, self-only)
  friendsActivity: {
    recentActivity: [{
      actorUserId, username, displayName, eventType,
      action, detail, payload, occurredAt
    }]
  },

  // Card 3 — LEGACY (keep reading until UI migrated)
  friendsActivityLegacy: { recentActivity: [{ username, action, detail, occurredAt }] }
}
```

### Recommended UI behavior per card

**Card 1 (Verse Activity):**
- Show `activeNow` as green dot + verse name: "Active now: Aesthetics"
- Show `todayTimeline` as mini-timeline: "Today: entered Tech, visited Anime"
- Show `lastEventAt` as relative time: "Last seen: 5m ago"
- Empty state: "No recent verse activity"
- Privacy state: card hidden if `verse_activity_visibility` excludes viewer

**Card 2 (Connector/Spotify):**
- If no linked Spotify: show "Connect Spotify" button → calls `GET /connectors/spotify/start` → redirect to `authUrl`
- If linked but no activity: "No recent activity"
- If activity with `isPlaying: true`: show album art, track name, artist, progress bar
- If activity with `isPlaying: false`: "Last played: [track]"
- Privacy: self-only by default (connector_activity_visibility)

**Card 3 (Friends Activity):**
- Self-only card (only visible on your own profile)
- Show as a feed of friend actions with avatars
- Realtime: subscribe to `friend_activity_events` filtered by own user ID
- Empty state: "Your friends haven't been active recently"

### Realtime subscription setup (frontend)
```js
// Use existing token bridge:
const { token } = await axios.get('/rora/main/realtime/token');
const client = createClient(SUPABASE_URL, token);

// Card 1: own verse activity
client.channel('verse-activity')
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'user_verse_activity_events' }, handler)
  .subscribe();

// Card 2: own connector activity
client.channel('connector-activity')
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'connector_activity' }, handler)
  .subscribe();

// Card 3: friend activity for viewer
client.channel('friend-activity')
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'friend_activity_events' }, handler)
  .subscribe();
```

### Env vars Codex should NOT touch
- `CONNECTOR_TOKEN_ENC_KEY` — backend-only encryption key
- `SPOTIFY_CLIENT_SECRET` — backend-only OAuth secret
- `SUPABASE_SERVICE_ROLE_KEY` — backend-only
- `SUPABASE_JWT_SECRET` — backend-only

---

## Files Created/Modified

### New files
- `backend-logic/roraArch/models/verseActivityModel.js` — CRUD for user_verse_activity_events
- `backend-logic/roraArch/models/friendActivityModel.js` — fan-out insert + viewer read
- `backend-logic/roraArch/services/verseActivityService.js` — Card 1 recording + summary
- `backend-logic/roraArch/services/friendActivityService.js` — Card 3 fan-out + stream read
- `backend-logic/roraArch/services/spotifyConnectorService.js` — OAuth + token encryption
- `scripts/pollSpotifyActivity.js` — cron-friendly Spotify poller

### Modified files
- `backend-logic/roraArch/mainController.js` — imports, Spotify routes, profile endpoint extended
- `backend-logic/roraArch/services/verseEventService.js` — hooks for profile activity + friend fan-out
- `backend-logic/roraArch/services/mainContentService.js` — hook for friend_posted_main_content
- `backend-logic/roraArch/services/identityService.js` — hook for friend_updated_profile
- `backend-logic/roraArch/contracts/profilePrivacy.js` — added verse_activity_visibility, connector_activity_visibility + privacy gates
