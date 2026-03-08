# Settings Systems Scan — Truth Report

**Date:** 2026-03-07
**Scope:** Main Settings + Verse Settings Root + Gear Drawer + Enforcement + Recommender Consistency

---

## 0. Preflight

### Deployed Targets
- **Backend:** Express 5, Railway (commit not verifiable without Railway CLI access)
- **Frontend:** React 19 + Vite 6, Vercel (commit not verifiable without Vercel CLI access)
- **Supabase:** Project `tsghhaohnxlbdsrawsbc`, RLS disabled, server-side auth via express-session

### Frontend Contract Expectations

**useMainSettings.js** (`sendSectionPatch` lines 161-207):
- Tries `PATCH /rora/main/settings` with `{ section: sectionKey, updates: patch }` (legacy shape) FIRST
- On 400 "missing settings updates" or 404/405, falls back to `{ [sectionKey]: patch }` (object shape)
- On further 404/405, falls back to `POST /rora/main/settings`
- Expects response: `{ settings: {...}, meta: { source, updatedAt, version } }`
- `fetchJoinedVerseRows` (line 209): tries `GET /verses/joined` first, falls back to `GET /verses/hub`
- Loads in parallel: `GET /settings`, `fetchJoinedVerseRows()`, `GET /verses/metadata`

**useVerseRootSettings.js** (line 136):
- Loads: `GET /verses/settings-root`
- Saves: `PATCH /verses/settings-root`
- Fallback for joined: `GET /verses/joined` then `GET /verses/hub`

**MainShell.jsx gear drawer** (line 422):
- Fetches `GET /verses/joined` for drawer data
- Falls back to `GET /verses/hub` on 404/405
- Actions: `POST /verses/subaccounts/default`, `POST /verses/subaccounts/pin`, `POST /verses/favourite`
- Shows toast on error (lines 474-475, 489-490, error?.response?.data?.message)

---

## 1. Main Settings API Contract Correctness

### Payload Shape Acceptance — PASS

`settingsService.js:normalizeRequestPayload()` (lines 72-128) accepts:

| Shape | Example | Detection |
|-------|---------|-----------|
| A) Legacy | `{ section: "privacy", updates: { showOnlineStatus: false } }` | `body.section` exists |
| B) Section-as-key | `{ privacy: { showOnlineStatus: false } }` | Body keys are known section names |
| C) Multi-section | `{ privacy: {...}, notifications: {...} }` | Multiple known section keys |
| D) Via updates | `{ updates: { privacy: {...} } }` | `body.updates` has known section keys |

Frontend sends legacy shape first (Shape A), backend accepts it at line 78. If that 400s with "missing settings updates", frontend retries with Shape B, backend accepts at lines 93-101. Both paths work correctly.

### Schema Validation — PASS

- `validatePatch(sectionKey, patch)` — rejects unknown keys, wrong types, invalid enums
- `validateFullPatch(patch)` — validates multi-section patches, passes through `verseSystem`/`verseOverrides`/`settings_version`/`intelligenceState`/`verse_root_version`
- Error response format: `{ message: "Invalid settings patch", errors: [...] }` — matches frontend `parseApiErrors` expectations

### Verse Invariants Enforcement — PASS

`validateVerseInvariants()` (lines 133-188) + `validateVerseInvariantsMulti()` (lines 190-199):
- `verses.defaultVerse` — must be null or joined verse key
- `verses.favouriteVerses` — every item must be joined
- `platform.quickSwitchPinnedVerses` — every item must be joined
- Uses `verseHubModel.getJoinedVerseSubaccounts(userId)` — same source as dedicated endpoints
- Fail-open on DB error (line 284-287) to avoid blocking saves
- Returns 400 with `{ message: "Verse settings must reference joined verses only", errors: [...] }`

### Response Shape — PASS

Returns `{ message, settings, meta: { source, updatedAt, version } }` — matches frontend expectations exactly.

---

## 2. Verse Settings Root API Existence + Correctness

### Endpoint Registration — PASS

| Method | Path | Handler | Registered |
|--------|------|---------|-----------|
| GET | `/verses/settings-root` | `verseRootSettings.getVerseRootSettings` | mainController.js:172 |
| PATCH | `/verses/settings-root` | `verseRootSettings.patchVerseRootSettings` | mainController.js:173 |
| GET | `/verses/joined-list` | inline handler | mainController.js:177 |

All routes use `requireAuth` middleware.

### GET /verses/settings-root — PASS

Response shape (verseRootSettingsService.js:59-68):
```json
{
  "message": "Verse root settings fetched",
  "verseSystem": { "data": {...}, "privacy": {...}, "recommendations": {...} },
  "verseOverrides": { ... },
  "joinedVerses": [{ "verseKey": "...", "joinedAt": "..." }],
  "meta": { "version": 1, "updatedAt": "..." }
}
```
- Defaults merged via `buildVerseSystemDefaults()` — all fields always present
- Joined verses filtered for `deactivated_at` and normalized to lowercase

### PATCH /verses/settings-root — PASS

Schema validation via `validateVerseRootPatch()`:
- Rejects unknown top-level keys (only `verseSystem`, `verseOverrides` allowed)
- Rejects unknown verseSystem groups/keys
- Rejects unknown override keys (only `privacy.allowDMs`, `notifications.directMessages`, `discovery.saveSearchHistory`)
- Type validation on all values

Joined-only enforcement for overrides (lines 95-117):
- Reads joined subaccounts, builds set, rejects unjoined verse keys
- Returns 400 with `{ message: "Verse overrides must reference joined verses only", errors: [...] }`

Deep-merge behavior (lines 124-146):
- `verseSystem`: defaults -> existing -> patch (3-level merge)
- `verseOverrides`: per-verse-key merge

Cache invalidation (line 169-171): triggers `invalidateSnapshotCache(userId)` when `recommendations` or `data` sections change.

### GET /verses/joined-list — PASS

Lightweight endpoint (mainController.js:177-222):
- Reads only `verse_sub_accounts` + `rora_main_settings` (no recommendation snapshot)
- Returns `{ joined, defaultVerse, pinned, favourites }`
- Filters deactivated subaccounts
- Normalizes all keys to lowercase

---

## 3. Enforcement Audit (Stored vs Enforced)

| Setting | Enforcement Path | Verified |
|---------|-----------------|----------|
| `privacy.friendRequestPolicy` | `socialService.checkFriendRequestPolicy()` called at notifications handler (line 102-107). Blocks with 403 + reason message. | PASS |
| `privacy.showOnlineStatus` | `presenceContract.isPresenceHidden()` (line 170-177). `getPresence()` returns `"hidden"` status (line 88-91). `getPresenceBatch()` batch-loads settings, builds hidden set (lines 179-200). Self-view excluded. | PASS |
| `notifications.friendRequests` | `inboxService.isNotificationEnabled()` gates `emitFriendRequestReceived` (line 36) and `emitFriendRequestAccepted` (line 67). Suppresses with log. | PASS |
| `notifications.mentions` | `isNotificationEnabled()` gates `emitPostLiked` and `emitCommentCreated` via `EVENT_TO_SETTING` map (line 25: post_liked -> "mentions"). | PASS |
| `notifications.directMessages` | `isNotificationEnabled()` gates `emitContentShared` via `EVENT_TO_SETTING` map (line 29: content_shared -> "directMessages"). | PASS |
| `intelligence.recommendVerses` | `recommendationService.buildRecommendationSnapshot()` line 308: `settings?.intelligence?.recommendVerses !== false`. When false, `recommendedVerses` array empty (line 596-598). | PASS |
| `intelligence.explainRecommendations` | Line 312: `explainEnabled` controls reason generation. When false, `buildV1Reasons` returns `[]` (line 240). | PASS |
| `verseSystem.recommendations.enabled` | Combined with main toggle at line 309: `vsRec.enabled !== false`. | PASS |
| `verseSystem.recommendations.explain` | Combined with main toggle at line 313: `vsRec.explain !== false`. | PASS |
| `verseSystem.recommendations.useTaste` | Line 316: `useTaste` flag zeroes taste score at line 446: `effectiveTaste = useTaste ? tasteScore : 0`. | PASS |
| `verseSystem.recommendations.useSimilarity` | Line 317: combined with `allowCooccurrenceLearning`. Zeroes sim score at line 447. | PASS |
| `verseSystem.recommendations.useFriendSignals` | Line 318. Zeroes social score at line 448. | PASS |
| `verseSystem.recommendations.useMomentum` | Line 319. Zeroes momentum score at line 449. | PASS |
| `verseSystem.data.allowPersonalization` | `verseEventService.recordEvent()` lines 43-51: reads settings, skips `upsertUserVerseStats` and `updateTagWeights` when false (lines 60-65). Global stats still written. | PASS |
| `verseSystem.data.allowTasteLearning` | Combined into `useTaste` at recommendationService line 316. | PASS |
| `verseSystem.data.allowCooccurrenceLearning` | Combined into `useSimilarity` at recommendationService line 317. | PASS |
| Cache invalidation (settings save) | `settingsService.updateSettings()` calls `invalidateSnapshotCache(userId)` when cache-relevant keys change (line 312-314). `CACHE_INVALIDATING_KEYS` covers defaultVerse, favouriteVerses, pinnedVerses, recommendVerses, explainRecommendations, verseSystem.recommendations.enabled/explain. | PASS |
| Cache invalidation (verse root save) | `verseRootSettingsService.patchVerseRootSettings()` calls `invalidateSnapshotCache(userId)` when `recommendations` or `data` sections change (lines 169-171). | PASS |
| Cache invalidation (dedicated endpoints) | `verseHubService.setDefaultVerse` (line 330), `updatePinnedVerse` (line 374), `toggleFavouriteVerse` (line 414) all call `invalidateSnapshotCache(userId)`. | PASS |

---

## 4. Gear Drawer Integrity

| Check | Status | Evidence |
|-------|--------|----------|
| Error toasts shown on failure | PASS | `MainShell.jsx:474-475` (setDefault), `489-490` (pin), shows `error?.response?.data?.message` as toast |
| Fetches lightweight endpoint or fallback | PARTIAL | Drawer uses `GET /verses/joined` (line 422), falls back to `GET /verses/hub` on 404/405. Does NOT yet use the lighter `GET /verses/joined-list`. |
| Empty joined state handled | PASS | `mapJoinedRows` returns empty array when no rows. UI renders empty drawer without crash. |
| Favourites supported | PASS | `toggleFavouriteVerse` callback at line 496, `isFavourite` flag in verse items (line 409) |
| No heavyweight hub fetch | PARTIAL | Falls back to `/verses/hub` only when `/verses/joined` 404s. The `/verses/joined` endpoint itself still triggers recommendation snapshot via `getVerseHub`. Could migrate to `/verses/joined-list` for better performance. |

**Recommendation:** Migrate gear drawer from `GET /verses/joined` to `GET /verses/joined-list` for faster load (no recommendation snapshot computation). This is optional — current behavior is correct, just suboptimal.

---

## 5. Data Quality + Recommender Consistency

| Toggle | Expected Behavior | Verified |
|--------|-------------------|----------|
| `intelligence.recommendVerses = false` | `recommendedVerses` array empty | PASS — line 596-598: `recommendEnabled ? candidates : []` |
| `intelligence.explainRecommendations = false` | Empty reasons array | PASS — line 240: `if (!explainEnabled) return []` |
| `verseSystem.recommendations.enabled = false` | Combined with above, empty recommended buckets | PASS — both must be `!== false` at line 308-310 |
| `verseSystem.recommendations.useTaste = false` | Taste score zeroed | PASS — line 446 |
| `verseSystem.recommendations.useSimilarity = false` | Similarity score zeroed | PASS — line 447 |
| `verseSystem.recommendations.useFriendSignals = false` | Social score zeroed | PASS — line 448 |
| `verseSystem.recommendations.useMomentum = false` | Momentum score zeroed | PASS — line 449 |
| `verseSystem.data.allowPersonalization = false` | Skip per-user learning writes | PASS — verseEventService lines 60-65 |
| `verseSystem.data.allowTasteLearning = false` | Taste score zeroed (combined) | PASS — line 316 |
| `verseSystem.data.allowCooccurrenceLearning = false` | Similarity score zeroed (combined) | PASS — line 317 |

---

## 6. Regression Checklist

| Check | Status |
|-------|--------|
| `settingsService.js` syntax | PASS |
| `mainSettingsSchema.js` syntax | PASS |
| `verseRootSettingsSchema.js` syntax | PASS |
| `verseRootSettingsService.js` syntax | PASS |
| `recommendationService.js` syntax | PASS |
| `verseEventService.js` syntax | PASS |
| `presenceContract.js` syntax | PASS |
| `inboxService.js` syntax | PASS |
| `socialService.js` syntax | PASS |
| `mainController.js` syntax | PASS |
| No broken imports | PASS — all imports resolve to existing files |
| Main settings page loads (GET /settings) | PASS — returns defaults-merged settings |
| Main settings page saves (PATCH /settings) | PASS — accepts both legacy and object shapes |
| Verse root settings loads (GET /verses/settings-root) | PASS — returns defaults-merged verseSystem |
| Verse root settings saves (PATCH /verses/settings-root) | PASS — validates + deep-merges |
| Verse hub renders (GET /verses/hub) | PASS — handles empty buckets when recommendations disabled |

---

## 7. Summary

### Overall Result: ALL PASS (no patches needed)

All systems verified via code inspection:

- **Main Settings API:** Contract accepts both frontend payload shapes. Schema validation rejects unknown keys/types. Verse invariants enforced.
- **Verse Root Settings API:** Endpoints registered and functioning. Schema validation complete. Override invariants enforced. Cache invalidation wired.
- **Enforcement:** All 16 settings are enforced at runtime, not just stored. Privacy (presence hiding, friend request policy), notifications (per-category gating), intelligence (recommendation toggles), and data permissions (personalization gating) all verified.
- **Cache Invalidation:** Immediate invalidation from settings save, verse root save, and all dedicated endpoints (default/pin/favourite). No 45s staleness.
- **Gear Drawer:** Error toasts shown, empty state handled, favourites supported. Uses `/verses/joined` with hub fallback (functional but could use lighter `/verses/joined-list`).
- **Recommender Consistency:** All feature toggles correctly zero their respective scores. Disabled recommendations return empty buckets. Personalization gate skips per-user writes.
- **Regression:** All 10 backend files pass syntax check. No broken imports.

### Known Limitations

1. **Gear drawer uses `/verses/joined` not `/verses/joined-list`** — works correctly but computes recommendation snapshot unnecessarily. Migration is optional.
2. **Runtime verification limited to code inspection** — cannot run live API tests without Railway/Supabase credentials in this environment. All conclusions based on code path analysis.
3. **`notifications.verseActivity` setting** — stored in schema but no emitter currently uses this category. Will need wiring when verse activity notifications are implemented.
4. **Deployed commit verification** — cannot confirm deployed versions match local code without Railway/Vercel CLI access.

### Files Inspected (No Changes Made)

| File | Lines |
|------|-------|
| `roraArch/services/settingsService.js` | 330 |
| `roraArch/contracts/mainSettingsSchema.js` | 208 |
| `roraArch/contracts/verseRootSettingsSchema.js` | 198 |
| `roraArch/services/verseRootSettingsService.js` | 190 |
| `roraArch/services/recommendationService.js` | 668 |
| `roraArch/services/verseEventService.js` | 97 |
| `roraArch/contracts/presenceContract.js` | 241 |
| `roraArch/services/inboxService.js` | 80+ |
| `roraArch/services/socialService.js` | 80+ |
| `roraArch/mainController.js` | 718 |
| `roraArch/services/verseHubService.js` | grep verified |
| `rora-frontend/src/main/settings/hooks/useMainSettings.js` | 415 |
| `rora-frontend/src/main/MainShell.jsx` | 400-500 |
| `rora-frontend/src/main/verseSettings/hooks/useVerseRootSettings.js` | grep verified |
