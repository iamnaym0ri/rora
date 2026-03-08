# Rora Main Settings V1 Hardening + Enforcement Pass — Report

## Preflight Findings

**What was stored:** `rora_main_settings` table stores a flat JSONB blob per user with sections: account, privacy, notifications, social, platform, verses, intelligence (+ intelligenceState for recommendation signals). No schema version tracking. No validation on write — `sanitizePatch()` was a no-op that only checked for object type.

**What was enforced:** Only `intelligence.recommendVerses` and `intelligence.explainRecommendations` were enforced (in recommendationService's snapshot builder). All other settings (friendRequestPolicy, showOnlineStatus, notification toggles) were stored-only — no runtime behavior change.

**Drift risks:**
- Verse defaults duplicated in `verseService.getVerseSettingsDefaults()` and `verseModel.DEFAULTS_BY_VERSE_TYPE`
- Recommendation cache not invalidated on settings update, pin, default, or favourite changes
- Unknown keys accepted silently on PATCH — no schema enforcement
- No versioning — future shape changes would break clients

---

## 1. What Changed (Files + Behavior)

| File | Change |
|------|--------|
| `roraArch/contracts/mainSettingsSchema.js` | **NEW** — Schema, defaults, validation, migration |
| `roraArch/services/settingsService.js` | Schema validation, versioning, migration on read, cache invalidation on write, structured logs |
| `roraArch/services/verseHubService.js` | Cache invalidation on setDefault, updatePinned, toggleFavourite |
| `roraArch/services/socialService.js` | Friend request policy enforcement |
| `roraArch/services/inboxService.js` | Notification toggle gating on all emitters |
| `roraArch/contracts/presenceContract.js` | showOnlineStatus enforcement on getPresence + getPresenceBatch |
| `roraArch/mainController.js` | Pass requestingUserId to presence endpoints |
| `verseArch/verseService.js` | Unified defaults — imports from verseModel.DEFAULTS_BY_VERSE_TYPE |

---

## 2. Settings Schema Keys + Versioning

**MAIN_SETTINGS_VERSION = 1**

| Section | Key | Type | Default | Enum |
|---------|-----|------|---------|------|
| account | username | string (nullable) | null | — |
| account | email | string (nullable) | null | — |
| account | name | string (nullable) | null | — |
| privacy | profileVisibility | string | "public" | public, friends, private |
| privacy | friendRequestPolicy | string | "everyone" | everyone, friends_of_friends, none |
| privacy | showOnlineStatus | boolean | true | — |
| notifications | friendRequests | boolean | true | — |
| notifications | mentions | boolean | true | — |
| notifications | verseActivity | boolean | true | — |
| notifications | directMessages | boolean | true | — |
| social | prioritizeFriendsInFeed | boolean | true | — |
| social | includeFriendVerseActivityInOverview | boolean | true | — |
| platform | dashboardDensity | string | "comfortable" | compact, comfortable, expanded |
| platform | quickSwitchPinnedVerses | array | [] | — |
| verses | defaultVerse | string (nullable) | null | — |
| verses | autoSyncSubaccounts | boolean | true | — |
| verses | favouriteVerses | array | [] | — |
| intelligence | recommendVerses | boolean | true | — |
| intelligence | explainRecommendations | boolean | true | — |

**Versioning strategy:** `settings_version` integer stored in the settings blob. On read, if version < MAIN_SETTINGS_VERSION, `migrateSettings()` upgrades the shape. Currently v1 is the baseline — migration is a no-op that stamps the version. Future version bumps add migration steps.

---

## 3. Validation Rules + Error Examples

**Rules:**
- Unknown section key → 400 `Unknown settings section: 'foo'`
- Unknown key within known section → 400 `Unknown key 'bar' in section 'privacy'`
- Wrong type → 400 `privacy.showOnlineStatus: expected boolean, got string`
- Invalid enum value → 400 `privacy.friendRequestPolicy: value 'nobody' not in allowed values [everyone, friends_of_friends, none]`
- Null on non-nullable field → 400 `notifications.friendRequests: cannot be null`
- Valid partial patch → 200 (deep-merged into existing settings)
- `intelligenceState` and `settings_version` keys in full patches are silently passed through (internal use)

---

## 4. Enforcement Matrix

| Setting | Enforcement Location | Behavior |
|---------|---------------------|----------|
| privacy.friendRequestPolicy | socialService.notifications() | "none" → 403 reject all; "friends_of_friends" → require mutual friend adjacency; "everyone" → allow |
| privacy.showOnlineStatus | presenceContract.getPresence() / getPresenceBatch() | false → return status "hidden" to other users; own status still visible |
| notifications.friendRequests | inboxService.emitFriendRequestReceived/Accepted | false → suppress inbox event creation (social action still recorded) |
| notifications.mentions | inboxService.emitPostLiked/emitCommentCreated | false → suppress like/comment inbox events |
| notifications.directMessages | inboxService.emitContentShared | false → suppress shared content inbox events |
| intelligence.recommendVerses | recommendationService.buildRecommendationSnapshot | false → return empty recommended buckets |
| intelligence.explainRecommendations | recommendationService.buildV1Reasons | false → return empty reasons array, omit breakdown |

---

## 5. Cache Invalidation Fixes

**Before:** Recommendation snapshot cache (45s TTL) was only invalidated inside `recordVerseSignal()`. Settings updates, pin/default/favourite changes did NOT invalidate, causing stale hub data for up to 45 seconds.

**After:** `invalidateSnapshotCache(userId)` is called from:
- `settingsService.updateSettings` — when patch touches cache-relevant keys (defaultVerse, pinnedVerses, favouriteVerses, recommendVerses, explainRecommendations)
- `verseHubService.setDefaultVerse` — immediately after settings write
- `verseHubService.updatePinnedVerse` — immediately after settings write
- `verseHubService.toggleFavouriteVerse` — immediately after settings write
- `recommendationService.recordVerseSignal` — already existed (preserved)

Hub now reflects pin/default/favourite changes immediately.

---

## 6. Verse Defaults Unification

**Before:** `verseService.getVerseSettingsDefaults()` had a complete inline copy of aesthetics defaults (UI, profile, feed, discovery, tracker, notifications, privacy). `verseModel.DEFAULTS_BY_VERSE_TYPE` had its own copy (minus profile). Two independent sources that could drift.

**After:** `verseService.getVerseSettingsDefaults()` now imports from `verseModel.DEFAULTS_BY_VERSE_TYPE` as the canonical base, and only adds profile defaults dynamically (profile fields like displayName/bio are empty strings, not configuration). Unknown verse types get a generic fallback. No duplication.

---

## 7. What Remains for Codex (UI Alignment Tasks)

- Settings.jsx already displays all sections and sends correct PATCH payloads — will work with the new validation
- Frontend should handle 400 validation errors gracefully (toast the `errors` array)
- Add `meta.version` display if desired
- Consider showing enforcement status indicators next to settings that now have runtime effects
- Update VersesSection recommendation display to handle empty recommendations when toggle is off

---

## 8. What Remains for Later Phases

- **Block/mute system** — not in scope for V1 settings
- **Session management UI** — active sessions display, remote logout
- **profileVisibility enforcement** — currently stored but not enforced at profile view endpoints
- **social.prioritizeFriendsInFeed / includeFriendVerseActivityInOverview** — stored but not enforced in feed ranking
- **platform.dashboardDensity** — stored but only consumed by frontend (no backend enforcement needed)
- **verses.autoSyncSubaccounts** — stored but not enforced
- **notifications.verseActivity** — stored but no verse activity inbox emitter exists yet
- **ETag/If-Match header** — optional staleness detection (5.1 in spec)
- **Dev-only shape assertion** — guard comparing verseModel defaults shape across verse types (3.2 in spec)
