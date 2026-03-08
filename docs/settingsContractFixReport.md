# Verse Settings (Root) V1 + Main Settings Contract Fixes — Report

## 1. Preflight Findings

### Payload Mismatch (CRITICAL)
**Frontend sends:** `PATCH /rora/main/settings` with body `{ privacy: { showOnlineStatus: false } }`
(from `useMainSettings.js:147` — `sendSectionPatch` builds `{ [sectionKey]: patch }`)

**Backend expected:** `{ section: "privacy", updates: { showOnlineStatus: false } }`
(from `settingsService.js:98` — looks for `body.section` + `body.updates`)

**Result:** Backend sees no `body.section` and no `body.updates`, falls into the "Missing settings updates" 400 response. Settings page cannot save.

### Invariants Bypass
- `verseHubService.setDefaultVerse`, `updatePinnedVerse`, `toggleFavouriteVerse` all enforce "must be joined" via `getJoinedVerseSubaccounts` check.
- But `settingsService.updateSettings` performed no such check — a PATCH with `{ verses: { defaultVerse: "unjoined-verse" } }` would succeed silently, storing an invalid verse key.
- Same bypass possible for `favouriteVerses` and `quickSwitchPinnedVerses`.

### Presence + Social Enforcement
Confirmed working from previous pass:
- `presenceContract.js` — `getPresence`/`getPresenceBatch` respect `showOnlineStatus`
- `socialService.js` — `checkFriendRequestPolicy` enforces `friendRequestPolicy`
- `inboxService.js` — notification toggle gating on all emitters

---

## 2. Main Settings Contract Changes (Phase 1)

### Accepted Payload Shapes

The backend now accepts **three** payload shapes via `normalizeRequestPayload()`:

| Shape | Example | How Detected |
|-------|---------|-------------|
| A) Legacy | `{ section: "privacy", updates: { showOnlineStatus: false } }` | `body.section` exists |
| B) Section-as-key | `{ privacy: { showOnlineStatus: false } }` | Body has exactly known section key(s) |
| C) Via updates | `{ updates: { privacy: { showOnlineStatus: false } } }` | `body.updates` has known section key(s) |

Multi-section patches also supported: `{ privacy: {...}, notifications: {...} }`.

Unknown shapes → 400 with hint message.

### Example Request/Response

**Request:** `PATCH /rora/main/settings`
```json
{ "privacy": { "friendRequestPolicy": "none" } }
```

**Response 200:**
```json
{
  "message": "Settings updated",
  "settings": { ... full merged settings ... },
  "meta": { "source": "db", "updatedAt": "2026-03-07T...", "version": 1 }
}
```

**Request (unknown key):** `PATCH /rora/main/settings`
```json
{ "privacy": { "unknownField": true } }
```

**Response 400:**
```json
{
  "message": "Invalid settings patch",
  "errors": ["Unknown key 'unknownField' in section 'privacy'"]
}
```

---

## 3. Verse Invariants Enforcement (Phase 2)

After schema validation passes, `settingsService.updateSettings` runs `validateVerseInvariants()`:

| Key | Rule | Error Message |
|-----|------|---------------|
| `verses.defaultVerse` | Must be null or a joined verse key | `verses.defaultVerse: 'X' is not a joined verse` |
| `verses.favouriteVerses` | Every item must be a joined verse key | `verses.favouriteVerses: 'X' is not a joined verse` |
| `platform.quickSwitchPinnedVerses` | Every item must be a joined verse key | `platform.quickSwitchPinnedVerses: 'X' is not a joined verse` |

- Empty arrays and null are always allowed.
- Checks use `verseHubModel.getJoinedVerseSubaccounts(userId)` — same function as dedicated endpoints.
- If invariant check itself errors (DB issue), write is allowed (fail-open to avoid blocking saves).
- Aligns exactly with `verseHubService` dedicated endpoint invariants.

---

## 4. Verse Root Settings V1 Schema (Phase 3)

**VERSE_ROOT_SETTINGS_VERSION = 1**

Stored inside `rora_main_settings.settings` under `verseSystem` and `verseOverrides` keys.

### verseSystem Schema

| Group | Key | Type | Default | Purpose |
|-------|-----|------|---------|---------|
| data | allowPersonalization | boolean | true | When false, per-user learning tables (verse_stats, tag_weights) are not written |
| data | allowCooccurrenceLearning | boolean | true | When false, co-occurrence similarity score zeroed in recommendations |
| data | allowTasteLearning | boolean | true | When false, taste score zeroed in recommendations |
| privacy | defaultAllowDMs | boolean | true | Cross-verse DM privacy default (stored for future UI) |
| privacy | defaultShowInDirectory | boolean | true | Whether user appears in verse directories (stored for future UI) |
| recommendations | enabled | boolean | true | When false, recommendation buckets return empty (combined with intelligence.recommendVerses) |
| recommendations | explain | boolean | true | When false, reasons/breakdown omitted (combined with intelligence.explainRecommendations) |
| recommendations | useFriendSignals | boolean | true | When false, social score zeroed |
| recommendations | useMomentum | boolean | true | When false, momentum score zeroed |
| recommendations | useSimilarity | boolean | true | When false, co-occurrence similarity zeroed |
| recommendations | useTaste | boolean | true | When false, taste vector score zeroed |

### verseOverrides Schema

Per-verse override map: `{ [verseKey]: { "path.key": value } }`

Allowed override keys:
- `privacy.allowDMs` (boolean)
- `notifications.directMessages` (boolean)
- `discovery.saveSearchHistory` (boolean)

Override keys must reference joined verses (invariant enforced).

---

## 5. Endpoints Added/Changed

### New Endpoints

| Method | Path | Service | Purpose |
|--------|------|---------|---------|
| GET | `/rora/main/verses/settings-root` | verseRootSettingsService.getVerseRootSettings | Returns verseSystem + verseOverrides + joined verse list |
| PATCH | `/rora/main/verses/settings-root` | verseRootSettingsService.patchVerseRootSettings | Validates + deep-merges verse root settings |
| GET | `/rora/main/verses/joined-list` | inline handler | Lightweight: returns joined list + default/pinned/favourites without computing recommendations |

### GET /verses/settings-root Response Shape
```json
{
  "message": "Verse root settings fetched",
  "verseSystem": { "data": {...}, "privacy": {...}, "recommendations": {...} },
  "verseOverrides": { "aesthetics": { "privacy.allowDMs": false } },
  "joinedVerses": [{ "verseKey": "aesthetics", "joinedAt": "..." }],
  "meta": { "version": 1, "updatedAt": "..." }
}
```

### GET /verses/joined-list Response Shape
```json
{
  "joined": [{ "verseKey": "aesthetics", "joinedAt": "..." }],
  "defaultVerse": "aesthetics",
  "pinned": ["tech"],
  "favourites": ["aesthetics"]
}
```

### Changed Endpoints

| Method | Path | Change |
|--------|------|--------|
| PATCH | `/rora/main/settings` | Now accepts `{ sectionKey: patch }` shape + verse invariant enforcement |

---

## 6. Enforcement Wiring Points

### Recommendation Service (recommendationService.js)
- `verseSystem.recommendations.enabled === false` → empty recommended buckets (combined with `intelligence.recommendVerses`)
- `verseSystem.recommendations.explain === false` → empty reasons array
- `verseSystem.recommendations.useTaste === false` OR `verseSystem.data.allowTasteLearning === false` → taste score zeroed
- `verseSystem.recommendations.useSimilarity === false` OR `verseSystem.data.allowCooccurrenceLearning === false` → similarity score zeroed
- `verseSystem.recommendations.useFriendSignals === false` → social score zeroed
- `verseSystem.recommendations.useMomentum === false` → momentum score zeroed

### Verse Event Service (verseEventService.js)
- `verseSystem.data.allowPersonalization === false` → skip `upsertUserVerseStats` and `updateTagWeights` writes
- Event log insert and global daily stats still written (aggregate, non-personal)
- Cache invalidation from `patchVerseRootSettings` when `recommendations` or `data` section changes

---

## 7. Lightweight Joined Endpoint (Phase 4)

`GET /rora/main/verses/joined-list` — reads only `verse_sub_accounts` + `rora_main_settings`, no recommendation snapshot computation.

Payload: `{ joined, defaultVerse, pinned, favourites }`

Gear drawer can migrate to this endpoint to avoid full hub snapshot load.

---

## 8. Files Changed

| File | Change |
|------|--------|
| `roraArch/services/settingsService.js` | Payload normalization (3 shapes), verse invariant validation, multi-section support |
| `roraArch/contracts/mainSettingsSchema.js` | Added passthrough for verseSystem/verseOverrides sections in validateFullPatch |
| `roraArch/contracts/verseRootSettingsSchema.js` | **NEW** — Verse root settings schema, validation, defaults, migration |
| `roraArch/services/verseRootSettingsService.js` | **NEW** — GET/PATCH handlers for verse root settings |
| `roraArch/services/recommendationService.js` | Reads verseSystem toggles, zeroes disabled feature scores |
| `roraArch/services/verseEventService.js` | Checks allowPersonalization before writing per-user learning data |
| `roraArch/mainController.js` | Added verseRootSettings import + 3 new routes (settings-root GET/PATCH, joined-list GET) |

---

## 9. What Codex Must Do Next (UI Tasks)

1. **Settings UI should just work now** — `sendSectionPatch` sends `{ [sectionKey]: patch }` which the backend now accepts. No frontend changes needed for existing settings save.

2. **Add toasts for gear drawer invariant errors** — When `setDefaultVerse` / `updatePinnedVerse` returns 400, show `response.data.message` as toast error.

3. **Build Verse Settings (Root) UI** — New settings surface consuming:
   - `GET /rora/main/verses/settings-root` for load
   - `PATCH /rora/main/verses/settings-root` for save
   - Display verseSystem sections: Data Permissions, Privacy Defaults, Recommendation Controls
   - Optional: verseOverrides UI (per-verse toggle overrides)

4. **Optionally migrate gear drawer** to `GET /rora/main/verses/joined-list` for faster drawer load (avoids recommendation snapshot computation).

5. **Handle 400 validation errors** — The `errors` array in 400 responses can be displayed as toast lines or inline errors. The `useMainSettings` hook already parses `data.errors` correctly.
