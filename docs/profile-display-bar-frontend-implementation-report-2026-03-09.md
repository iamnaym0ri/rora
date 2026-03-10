# Profile Display Bar Frontend Implementation Report
Date: 2026-03-09
Scope: Frontend completion for Profile Display Bar cards in Main Profile.

## A) Preflight Results

### A.1 Profile payload field verification
Status: PASS with migration note.

Observed in backend profile response builder:
- `activity.connectorActivity.recentActivity` exists.
- `activity.friendsActivity.recentActivity` exists.
- `activity.friendsActivityLegacy` exists.
- `activity.verseActivityLegacy` exists.

Migration note:
- Existing `ProfileSection` consumed new connector/friends fields directly but had no defensive legacy fallback logic in the display bar.
- Frontend migration completed in this pass through new normalizers/hooks.

### A.2 Required backend endpoints verification
Status: PASS.

Confirmed routes in `backend-logic/roraArch/mainController.js`:
- `GET /rora/main/realtime/token`
- `GET /rora/main/profile/:userId`
- `GET /rora/main/connectors/catalog`
- `GET /rora/main/connectors`
- `GET /rora/main/connectors/activity`
- `GET /rora/main/connectors/spotify/start`
- `GET /rora/main/connectors/spotify/callback`
- `POST /rora/main/connectors/spotify/disconnect`

### A.3 Realtime env verification
Status: PASS (optional fallback handled).

Found frontend supabase env consumption:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Added profile feature flag:
- `VITE_PROFILE_ACTIVITY_ENABLE_REALTIME=1` (optional)

Behavior when missing/disabled:
- UI continues with profile snapshot + connector fetches.
- Realtime auto-disables safely.

### A.4 Realtime bridge reuse verification
Status: PASS.

Reused messages bridge token/auth pattern:
- token fetch from `/rora/main/realtime/token`
- `supabase.realtime.setAuth(token)` via existing messages adapter token helpers
- `postgres_changes` INSERT subscriptions

## B) What Was Implemented

### B.1 New profile activity module
Created `rora-frontend/src/main/profileActivity/`:
- `ProfileActivityBar.jsx`
- `cards/VerseActivityCard.jsx`
- `cards/ConnectorActivityCard.jsx`
- `cards/FriendsActivityCard.jsx`
- `hooks/useConnectorActivity.js`
- `hooks/useFriendsActivity.js`
- `hooks/useProfileActivityRealtime.js`
- `lib/activityNormalize.js`
- `lib/activityFormatters.js`
- `lib/realtimeProfileAdapter.js`

### B.2 ProfileSection integration
Updated `rora-frontend/src/main/sections/ProfileSection.jsx`:
- Replaced inline display bar JSX with `<ProfileActivityBar ... />`.
- Passed profile payload, viewer relation, verse metadata map, retry callback, and banner image.
- Removed old friends-activity local rotation state/effect tied to inline card rendering.

### B.3 Spotify callback route (frontend)
Added `rora-frontend/src/pages/SpotifyConnectorCallback.jsx`.
Updated routing in `rora-frontend/src/main.jsx`:
- Added protected route: `/connectors/spotify/callback`

Callback behavior:
- Reads `code` + `state`
- Calls backend callback endpoint
- Shows toast/status UI
- Redirects back to `/app`

### B.4 Styling implementation
Updated `rora-frontend/src/main/main.css` with new classes:
- `.profile-activity-bar`
- `.profile-activity-card`
- `.connector-tile`
- connector/friends row states
- private/empty/error states
- skeleton shimmer lines

Style direction:
- Near-black surfaces
- Thin borders
- No blue accents
- No new gradient usage introduced by new components

## C) Realtime Behavior

### C.1 Flag and enablement
- Flag: `VITE_PROFILE_ACTIVITY_ENABLE_REALTIME`
- Enabled only when:
  - flag is `1`
  - supabase client env is configured
  - viewer relation is self

### C.2 Tables subscribed
- `public.friend_activity_events` INSERT
- `public.connector_activity` INSERT

### C.3 Failure modes and safety
- Token unavailable: disables realtime path, keeps snapshot-based UI.
- Supabase not configured: no subscription attempted.
- Channel errors: token refresh attempt + no hard crash.
- UI never blocks on realtime setup.

### C.4 Debug hooks
- Debug events and snapshot are written to `window.__roraProfileRealtimeDebug`.

## D) Connector Placeholder Design Details

Implemented states:
1. No connectors linked:
- "Connect Spotify" CTA
- 3 disabled coming-soon tiles (Xbox/PlayStation/YouTube fallback)
- optional "Connector system updating" note if endpoint mismatch detected

2. Spotify linked but no activity:
- connected status line
- "No recent listening activity yet"
- guidance text that activity appears after playback
- Disconnect action

3. Activity exists:
- prominent top item with thumb/title/artist/state pill/time
- below list of up to 3 recent rows
- Disconnect action when Spotify linked

Outsider behavior:
- Card remains visible with private lock placeholder.

## E) Contract Mismatches Found and Handling

1. `connectorActivityLegacy` may be absent in payload.
- Handling: normalizer supports both new + legacy if present, gracefully empty if absent.

2. Realtime `friend_activity_events` INSERT payload does not include actor display payload in-row (username/avatar may be missing).
- Handling: hook normalizes row and performs best-effort actor enrichment via `/rora/main/pullUser` by actor id.
- If enrichment fails, UI still renders safe fallback actor copy.

3. Connector endpoint availability can vary by environment.
- Handling: connector hook treats 404/501 as "system updating" and keeps profile snapshot fallback.

## F) Manual QA Checklist Results

What was personally run:
- `npm run build` in `rora-frontend`: PASS.

What was validated in code path (not full live env validation):
- Friends card self-only rendering path.
- Legacy/new payload fallback logic for friends/connector normalization.
- Realtime adapter flag gating and fallback behavior.
- Spotify callback frontend exchange flow and redirect path.

Not fully validated locally (requires live backend/env providers):
- End-to-end Spotify OAuth round trip with real credentials.
- Live realtime inserts from Supabase websocket for friend/connector tables.
- Full UX behavior for real connector poller output rows.

## G) Remaining Future Work

1. Real provider expansions:
- Xbox/PlayStation/YouTube true integrations beyond placeholder tiles.

2. Realtime hardening:
- optional reconnect backoff metrics
- subscription health telemetry in UI

3. Friends activity enrichment:
- server-side include actor avatar/username in emitted row payload for zero-latency realtime display

4. Connector UX refinements:
- richer per-provider media cards
- deeper error states for provider downtime

5. Verse card modernization:
- optional migration to richer `activeNow/todayTimeline` rendering for Card 1 in the same modular style
