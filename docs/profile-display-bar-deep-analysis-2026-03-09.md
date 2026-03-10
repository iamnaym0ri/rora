# Rora Main Profile Display Bar Deep Analysis Report
Date: 2026-03-09
Scope: `rora-frontend/src/main/sections/ProfileSection.jsx` display bar in Main Profile, plus backend contracts and routes that feed it.

## 1. Executive Summary
The display bar exists visually and is wired end-to-end, but all three cards are still foundation-level implementations.

Current maturity (relative to your intended behavior):
- User verse activity card: 3/10
- Connector activity card: 1/10
- Friends activity card: 3/10
- Combined display bar readiness: ~23%

Main conclusion:
- The profile display bar is currently a summary shell, not a real-time intelligence surface.
- Connector activity is the most behind. The codebase has data contracts and CRUD scaffolding, but no real provider integrations, no sync/webhook ingestion layer, and no frontend management surface.

## 2. Product Intent vs Current Reality
Your intended behavior:
1) User verse activity: real-time tracking of what verses the user is active in over time.
2) Connector activity: live cross-platform presence (Spotify, PSN/Discord/Steam-like activity).
3) Friends activity: friends verse presence if privacy allows, otherwise friend profile/content change tracking.

Current behavior:
- Card 1 shows grouped subaccount rows, not a true event timeline.
- Card 2 shows connector activity rows only if they already exist in `connector_activity`; no first-party integration layer currently writes them.
- Card 3 shows only recent friend Main posts (self-view), rotating one snippet every 5s.

## 3. Implementation Map (What Actually Runs Today)
Frontend render and data source:
- Profile bar render: `rora-frontend/src/main/sections/ProfileSection.jsx:2256`
- Card titles and bindings:
  - Verse: `:2261-2262`
  - Connector: `:2273-2274`
  - Friends: `:2281`
- Data fetch for profile page: `axios.get('/rora/main/profile/:id')` at `ProfileSection.jsx:758` and call at `:768`

Backend route:
- Profile aggregation endpoint: `backend-logic/roraArch/mainController.js:510`
- Mounted at `/rora/main` via `backend-logic/routes.js:10`

Aggregation contract:
- Privacy + shape assembly: `backend-logic/roraArch/contracts/profilePrivacy.js:171`

## 4. Card-by-Card Deep Analysis

### 4.1 User Verse Activity (Card 1)
Current backend logic:
- Profile endpoint queries `verse_sub_accounts` with `versetype, last_active_at` (`mainController.js:591-592`).
- Rows are grouped by `versetype` (`:625+`).
- `eventCount` increments per row (`:636`), then sorted by latest `last_active_at` and clipped to 8 (`:642-645`).
- Frontend displays top 3 with `"<Verse Name>: <eventCount> signals"` (`ProfileSection.jsx:2262`).

What it can do now:
- Show which verses have active subaccount rows.
- Show a recency-sorted summary label.

What it cannot do (critical gaps):
- Not real-time for verse behavior.
- Not event-based. It does not read `verse_activity_events` or `verse_hub_events`.
- "Signals" is misleading: it currently counts grouped subaccount rows, not user activity events.
- No session timeline, no dwell/enter/click stream, no live updates.

Evidence of available but unused event systems:
- Main verse event ingestion exists: `/rora/main/verses/event` in `mainController.js:252`
- Event writer: `roraArch/services/verseEventService.js`
- Dedicated verse activity feed exists in verse domain: `backend-logic/verseArch/verseController.js:122` and model list functions at `verseModel.js:1382+`
- None of these are used by Profile Card 1.

Risk:
- The card appears functional but is semantically underpowered versus product intent.

Maturity score:
- 3/10

### 4.2 Connector Activity (Card 2)
Current backend logic:
- Connector foundation contract in `backend-logic/roraArch/contracts/connectorContract.js`.
- Catalog exists with Spotify/Steam/Discord marked `status: "planned"` (`connectorContract.js:24`, `:32`, `:41`, `:50`).
- Link/unlink/list activity endpoints exist in main controller:
  - `/connectors`: `mainController.js:468`
  - `/connectors/link`: `:477`
  - `/connectors/unlink`: `:486`
  - `/connectors/activity`: `:495`
  - `/connectors/catalog`: `:504`
- Profile endpoint consumes `connectors.getRecentActivity(profileUserId, 10)` (`mainController.js:589`) and maps summaries (`:648-654`).

What it can do now:
- Persist linked connector rows in `user_connectors`.
- Persist connector activity rows in `connector_activity` if server-side code calls `recordActivity`.
- Render up to 3 summaries on profile card (`ProfileSection.jsx:2274`).

What it cannot do (major gaps):
- No OAuth flow implementations.
- No webhook handlers for Spotify/Discord/Steam.
- No polling/sync workers for external provider activity.
- No frontend connector management screen in `rora-frontend/src` (no calls to connector endpoints found).
- No live presence semantics (listening now, gaming now, watching now) implemented.
- No connector-specific privacy settings surfaced in Main settings UI.

Critical evidence:
- `recordActivity()` exists in contract (`connectorContract.js:124`) but has no callsites in repo outside its own definition.
- Connector catalog explicitly marked planned.

Risk:
- Card 2 is mostly a data contract placeholder. It can show data only if data is manually injected or external scripts not present in this repo write to `connector_activity`.

Maturity score:
- 1/10

### 4.3 Friends Activity (Card 3)
Current backend logic:
- Profile endpoint loads friend IDs, then queries latest 12 Main posts by those friends (`mainController.js:659-664`).
- Builds `friendsActivity.recentActivity` entries with:
  - `action: "posted on Main"`
  - `detail: truncate(text_content, 110)` (`:667-673`)
- Privacy gate in contract: only included when `friends_activity_visibility` allows it (`profilePrivacy.js:242`).
- Default is self-only (`profilePrivacy.js:23`).

Current frontend logic:
- Card rendered only for self (`ProfileSection.jsx:2279`).
- Rotates one friend item every 5 seconds (`:1461-1466`).
- Shows username + detail only (`:2284-2285`).

What it can do now:
- Give owner-only rolling snippets of friends' recent Main posts.

What it cannot do (major gaps vs your target):
- No friend verse activity tracking in this card.
- No friend profile change tracking (pfp/banner/background changes).
- No fallback logic that switches behavior based on privacy preference (verse activity if allowed else profile changes).
- No real-time updates beyond page reload/local events.

Maturity score:
- 3/10

## 5. Realtime and Refresh Audit
Current state:
- Profile data is fetched on page load/target change, manual retry, and local custom event after own publish (`ProfileSection.jsx:758`, `:815`, `:1238`).
- No dedicated polling for profile activity cards.
- No websocket/SSE/subscription used by profile cards.
- Presence heartbeat exists globally every 60s from Main shell (`MainShell.jsx:217`, `:219`, `:227`) but this does not live-stream profile card activity payloads.

Impact:
- Display bar is near-static between profile reloads.

## 6. Privacy and Settings Mismatch
There are two privacy systems in play:
1) Profile access gate from Main settings (`profileVisibility`) via `canViewUserProfile`.
   - `backend-logic/roraArch/contracts/profileVisibility.js:14`
2) Card-level visibility in `user_profiles.privacy_settings` via `buildAggregatedProfile`.
   - `profilePrivacy.js:182-183`

Observed issue:
- Main settings schema/frontend exposes `profileVisibility`, `friendRequestPolicy`, `showOnlineStatus` (`mainSettingsSchema.js:19,24,29`, `settingsRegistry.js:48,63,78`).
- Privacy keys used by display aggregation (`friends_activity_visibility`, `saved_content_visibility`, etc.) are not surfaced in Main settings UI.

Result:
- Friends activity card privacy behavior is effectively fixed to DB defaults unless changed elsewhere.

## 7. Backend Functional Inventory for This Surface

Profile card payload source:
- GET `/rora/main/profile/:userId` -> aggregated profile object with:
  - `activity.verseActivity`
  - `activity.connectorActivity`
  - `activity.friendsActivity` (if privacy permits)

Supporting routes/services:
- Connectors
  - GET `/rora/main/connectors`
  - POST `/rora/main/connectors/link`
  - POST `/rora/main/connectors/unlink`
  - GET `/rora/main/connectors/activity`
  - GET `/rora/main/connectors/catalog`
- Presence
  - POST `/rora/main/presence/heartbeat`
  - POST `/rora/main/presence/status`
  - GET `/rora/main/presence/:userId`
  - POST `/rora/main/presence/batch`

Note:
- Dedicated verse activity stack exists separately under `/verses/activity*` and `verse_activity_events`, but Profile Card 1 does not consume it.

## 8. How Far Behind the "Connectors" Are
If connector means the second card specifically:
- It is far behind and still in foundation stage.
- Rough readiness: ~10% of intended product behavior.

If connector means all three display connectors/cards:
- Overall bar is present and wired but behaviorally incomplete.
- Rough readiness: ~23% of intended product behavior.

## 9. Priority Build Plan (Recommended)

P0 - Correct data semantics before UI polish
1) Rewire Card 1 to event-based verse activity:
   - Source from `verse_hub_events` and/or `verse_activity_events`.
   - Show true counts over a time window plus last event type/time.
2) Build connector ingestion pipeline:
   - Add provider auth + token lifecycle.
   - Add webhook/sync workers that call connector activity writes.
3) Replace Card 3 data model with dual-mode friend tracker:
   - Mode A: friend verse activity (when privacy allows).
   - Mode B: friend profile/content change events.

P1 - Realtime behavior
1) Introduce polling/subscription channel for activity cards.
2) Add diff-based refresh (avoid full profile reloads).

P2 - Privacy unification
1) Unify profile privacy sources (`rora_main_settings` vs `user_profiles.privacy_settings`).
2) Expose and persist settings that actually gate card visibility/behavior.

P3 - UX hardening
1) Empty states for Verse/Connector cards when arrays are empty.
2) Show timestamps and source pills/icons.
3) Add failure telemetry for missing connector activity writes.

## 10. Final Assessment
The display bar is currently a structural scaffold with partial data plumbing. It is not yet aligned with your intended live intelligence behavior. The biggest deficit is connector activity (provider integration and ingestion are missing). The second biggest deficit is that verse and friend cards are not driven by real event streams in the way your product intent requires.
