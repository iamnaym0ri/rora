# Rora Main Settings Deep Analysis Report (2026-03-07)

## 1. Objective
Assess the current state and completeness of the two settings surfaces in Rora Main:
- Verse settings (gear icon in Main top chrome)
- Main settings (sliders icon leading to `/settings`)

Also assess:
- How each setting persists and is enforced in runtime behavior
- Integration with Verse Hub and the recommendation/learning engine
- Missing foundational work required for beta-platform readiness (privacy, notifications, preferences, trust/safety, security, reliability)

---

## 2. Scope and Method
This assessment is code-grounded across frontend and backend.

Primary surfaces reviewed:
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/pages/Settings.jsx`
- `rora-frontend/src/main/sections/VersesSection.jsx`
- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/services/settingsService.js`
- `backend-logic/roraArch/models/settingsModel.js`
- `backend-logic/roraArch/services/verseHubService.js`
- `backend-logic/roraArch/services/recommendationService.js`
- `backend-logic/roraArch/services/recommendationConfig.js`

Verse-level settings system (for integration context):
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/blocks/features/settingsBlock.jsx`
- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseModel.js`

---

## 3. Architecture Snapshot

### 3.1 Main settings icon (sliders) path
- Icon and route trigger:
  - Main settings icon in top chrome: `rora-frontend/src/main/MainShell.jsx:483`
  - Click navigates to `/settings`: `rora-frontend/src/main/MainShell.jsx:482`
- Settings page data flow:
  - Fetch current settings: `rora-frontend/src/pages/Settings.jsx:54`
  - Save via PATCH/POST fallback: `rora-frontend/src/pages/Settings.jsx:88`, `:97`
- Backend endpoint wiring:
  - `GET /rora/main/settings`: `backend-logic/roraArch/mainController.js:150`
  - `PATCH /rora/main/settings`: `backend-logic/roraArch/mainController.js:151`
  - `POST /rora/main/settings`: `backend-logic/roraArch/mainController.js:152`

### 3.2 Verse settings icon (gear) path
- Verse settings icon in top chrome: `rora-frontend/src/main/MainShell.jsx:475`
- Drawer state and fetch:
  - Open state: `rora-frontend/src/main/MainShell.jsx:102`
  - Hub context fetch: `rora-frontend/src/main/MainShell.jsx:361`, `:364`
- Drawer actions:
  - Set default verse: `rora-frontend/src/main/MainShell.jsx:389`
  - Pin/unpin verse: `rora-frontend/src/main/MainShell.jsx:401`
- Drawer UI currently exposes only default + pin controls:
  - `rora-frontend/src/main/MainShell.jsx:561-589` (rendered rows/actions)

### 3.3 Persistence layer
- Main settings storage:
  - DB table `rora_main_settings`: `backend-logic/roraArch/models/settingsModel.js:43`, `:70`
  - Optional runtime file fallback behind env toggle: `backend-logic/roraArch/models/settingsModel.js:5`
- Verse settings storage:
  - Canonical table `verse_user_settings`: `backend-logic/verseArch/verseModel.js:7`

---

## 4. Current State: Verse Settings (Gear Icon in Main)

### 4.1 What is implemented
The Main gear drawer is operational for:
- Viewing joined verse rows (`/rora/main/verses/hub`)
- Setting default verse (`/rora/main/verses/subaccounts/default`)
- Pinning/unpinning verses (`/rora/main/verses/subaccounts/pin`)

Relevant backend behavior:
- Default verse write to `settings.verses.defaultVerse`: `backend-logic/roraArch/services/verseHubService.js:325`
- Pinned verses write to `settings.platform.quickSwitchPinnedVerses`: `backend-logic/roraArch/services/verseHubService.js:366`

### 4.2 What is missing
The drawer is narrowly scoped and does not manage broader verse configuration.

Missing in drawer today:
- No favourite management UI (even though backend + Verse Hub support it)
- No recommendation preference controls (recommend/explain)
- No verse privacy/notification/discovery controls
- No per-verse visual preferences (theme/accent/motion/etc.)
- No reset/import/export behavior

### 4.3 Completeness estimate (gear drawer)
- UI surface completeness for stated purpose "manage verse settings in rora main": **~35%**
- Persistence reliability for implemented controls (default/pin): **~80%**
- Functional breadth: **low**

Reasoning: it persists what it exposes, but it exposes only a thin subset of verse settings.

---

## 5. Current State: Main Settings (`/settings`)

### 5.1 Sections present in UI
Main settings page includes sections:
- Account: `Settings.jsx:194`
- Privacy: `:225`
- Notifications: `:271`
- Social & Feed: `:297`
- Platform: `:323`
- Verses: `:364`
- Platform Intelligence: `:396`
- Session: `:428`

Defaults are defined server-side in `defaultSettingsForUser`: `backend-logic/roraArch/services/settingsService.js:27`.

### 5.2 Persistence behavior quality
- Good:
  - Read/merge defaults + saved settings: `settingsService.getSettings` `:69`
  - Sectional patching works and persists to DB: `settingsService.updateSettings` `:92`
- Risks:
  - No allowlist/type schema validation for section patches (`sanitizePatch` is shallow object check only): `settingsService.js:64`
  - Unknown keys can be stored silently (configuration drift risk)

### 5.3 Runtime enforcement matrix (critical)
Below is the practical "stored vs actually used" state.

| Setting key | Stored | Runtime usage found | Enforcement state |
|---|---:|---:|---|
| `social.prioritizeFriendsInFeed` | Yes | Yes (`feedService`) | Active |
| `platform.quickSwitchPinnedVerses` | Yes | Yes (`recommendation snapshot`, hub quick actions) | Active |
| `verses.defaultVerse` | Yes | Yes (`recommendation snapshot`, quick actions) | Active |
| `intelligence.recommendVerses` | Yes | Yes (`recommendation snapshot`) | Active |
| `intelligence.explainRecommendations` | Yes | Yes (`recommendation reasons`) | Active |
| `verses.favouriteVerses` | Yes (not shown in main settings page) | Yes (Verse Hub + snapshot) | Active but hidden from main settings UI |
| `privacy.profileVisibility` (main settings) | Yes | No direct enforcement in main pipeline | Stored-only currently |
| `privacy.friendRequestPolicy` | Yes | No usage found | Stored-only currently |
| `privacy.showOnlineStatus` | Yes | No usage found | Stored-only currently |
| `notifications.friendRequests/mentions/verseActivity/directMessages` | Yes | No gating found in main notification dispatch | Stored-only currently |
| `social.includeFriendVerseActivityInOverview` | Yes | No usage found | Stored-only currently |
| `platform.dashboardDensity` | Yes | No usage found | Stored-only currently |
| `verses.autoSyncSubaccounts` | Yes | No usage found | Stored-only currently |

Evidence highlights:
- Active social feed preference: `backend-logic/roraArch/services/feedService.js:131`
- Recommendation toggles consumed: `backend-logic/roraArch/services/recommendationService.js:300-301`
- Pinned/default/favourite consumed in snapshot context: `recommendationService.js:297-299`, `:591`

### 5.4 UX/CSS quality gap
The settings page uses many `main-settings-*` classes in JSX, but matching CSS selectors for key new classes were not found in the CSS files scanned. This suggests the page may be partially unstyled or inconsistently styled.

Implication: visual completeness likely lags functional persistence.

### 5.5 Completeness estimate (main settings)
- UI section coverage: **~75%**
- Persistence plumbing: **~80%**
- Actual behavioral enforcement: **~35%**
- Overall product completeness for beta settings expectations: **~45-50%**

---

## 6. Verse-Level Settings System (Deeper System Outside Main Gear)

There is a more complete per-verse settings system available inside verse routes (`/verse/:verseName/settings`), separate from the Main gear drawer.

### 6.1 Frontend capabilities
- Verse settings fetched in verse context: `rora-frontend/src/verseNav.jsx:106`
- Settings route exists: `verseNav.jsx` route definition near settings route (`path="settings"`)
- Settings block supports:
  - General UI (theme/accent/motion/compact)
  - Profile editor with media upload and crop controls
  - Feed defaults (`defaultLane`, `defaultSort`, `autoplay`, sensitive content)
  - Discovery toggles
  - Tracker toggles
  - Verse notifications toggles
  - Verse privacy controls
- Save/reset endpoints:
  - `settingsBlock.jsx:854` (GET)
  - `:890` (PATCH)
  - `:911` (RESET)
  - Profile media upload `:517`

### 6.2 Backend capabilities
- Verse settings endpoints wired in controller:
  - `backend-logic/verseArch/verseController.js:140-158`
- Service handlers:
  - `getVerseSettings`: `verseService.js:8371`
  - `patchVerseSettings`: `:8424`
  - `replaceVerseSettings`: `:8474`
  - `resetVerseSettings`: `:8523`
  - path set/delete: `:8571`, `:8632`

### 6.3 Runtime integration that is actually active
- UI shell theming/motion uses verse settings:
  - `rora-frontend/src/Verse.jsx:252-256`
- Feed behavior uses verse settings:
  - `feedBlock.jsx:53`, `:103`, `:351-352`
- Explore visibility uses verse settings:
  - `exploreBlock.jsx:229`, `:259`
- Search history write gate uses verse settings (`discovery.saveSearchHistory`):
  - `verseService.js:7044-7045`
- Tracker controls use verse settings:
  - `aestheticTrackerCard.jsx:250-255`
- Privacy and notification gating in verse social/messaging flows:
  - `allowDMs` / follow controls / private account checks and notify gating across service paths
  - Notification-kind gating for likes/comments/follows/dms uses `shouldNotify`: `verseService.js:3655`, usage at `4679`, `5122`, `5192`, `5329`, `7472`, `7684`

### 6.4 Important structural risk
Defaults are duplicated in two places:
- `verseService.getVerseSettingsDefaults`: `verseService.js:3480`
- `verseModel.DEFAULTS_BY_VERSE_TYPE`: `verseModel.js:1506`

These definitions are not identical (service includes a `profile` branch; model defaults do not clearly mirror full service shape), creating drift risk.

---

## 7. Recommendation/Learning Integration Assessment

### 7.1 What settings influence recommendations today
From `recommendationService.buildRecommendationSnapshot`:
- `verses.defaultVerse`
- `platform.quickSwitchPinnedVerses`
- `verses.favouriteVerses`
- `intelligence.recommendVerses`
- `intelligence.explainRecommendations`

Evidence:
- `backend-logic/roraArch/services/recommendationService.js:297-301`, `:591`

### 7.2 Learning pipeline state
The recommendation layer is V1 event-driven and writes to dedicated learning tables:
- `verse_hub_events`
- `verse_user_verse_stats`
- `verse_user_tag_weights`
- `verse_global_stats_daily`
- `verse_pair_stats_daily`

Evidence:
- `backend-logic/roraArch/services/verseEventService.js`
- `backend-logic/roraArch/models/verseEventModel.js`

### 7.3 Cache consistency risk (important)
Recommendation snapshot cache TTL is 45s:
- `recommendationConfig.js:95`

Cache invalidation behavior:
- Explicitly invalidated in `recordVerseSignal`: `recommendationService.js:199`
- Not visibly invalidated when generic main settings are updated via `settingsService.updateSettings`
- `updatePinnedVerse` and `toggleFavouriteVerse` update settings but do not call `recordVerseSignal`

Impact:
- Settings-driven recommendation context (pinned/favourites/recommend toggle) can appear stale up to cache TTL in some flows.

---

## 8. Beta Readiness Gap Analysis (What Is Missing)

### 8.1 Settings foundation gaps
1. **Schema governance**
- No strict settings schema validation, type checks, or key allowlists on main settings updates.
- No settings versioning/migration mechanism.

2. **Consistency guarantees**
- Snapshot cache invalidation is partial and action-dependent.
- Duplicate default definitions for verse settings create drift risk.

3. **Cross-surface parity**
- Main gear drawer manages only default/pin, while deeper verse settings exist elsewhere.
- Main settings page and Verse settings controls overlap conceptually but are not unified by a central settings contract.

### 8.2 Product feature gaps for a full beta platform
1. **Privacy**
- Main privacy settings largely stored-only (not enforced).
- Missing block/mute lists, discoverability controls, profile data field-level visibility controls in Main settings surface.

2. **Notifications**
- Main notification toggles are not enforcing delivery behavior in the main notification pipeline.
- Missing channel-level controls (in-app vs push vs email), quiet hours, digest windows.

3. **Account & security**
- Missing password/email change flow in settings.
- Missing active sessions view + revoke, device history, 2FA/passkey controls.
- Missing account deletion/deactivation workflow.

4. **Preferences & accessibility**
- Missing timezone/language/locale controls in main settings.
- Missing accessibility controls (font scaling/high-contrast/screen-reader optimizations) at platform level.

5. **Trust/compliance**
- Missing data export/download and data deletion requests.
- Missing explicit consent and data-use controls for personalization/recommendations.

6. **Admin/ops**
- Missing settings audit trail and "last changed by" metadata.
- Missing feature-flag rollout controls tied to settings availability.

---

## 9. Practical Completeness Scores

### 9.1 Verse settings gear (Main top chrome)
- Functional scope: **35/100**
- Persistence quality for existing controls: **80/100**
- Beta readiness as "verse settings manager": **40/100**

### 9.2 Main settings page (`/settings`)
- UI coverage breadth: **75/100**
- Persistence mechanics: **80/100**
- Runtime enforcement coverage: **35/100**
- Beta readiness as full platform settings center: **50/100**

### 9.3 Deeper verse settings system (`/verse/:verseName/settings`)
- Aesthetics verse completeness: **70/100**
- Cross-verse generalization completeness: **45/100**
- Integration into runtime behaviors: **75/100**

---

## 10. Recommended Implementation Roadmap

### Phase 0 (Immediate hardening)
1. Add strict schema validation + allowlists for `/rora/main/settings` updates.
2. Add deterministic cache invalidation for recommendation snapshots on settings writes (main settings updates, pin/favourite/default changes).
3. Consolidate verse defaults into one source of truth (service + model parity).
4. Add missing CSS for `main-settings-*` classes or align JSX classes to existing stylesheet.

### Phase 1 (Behavioral wiring)
1. Wire main privacy settings into actual policy enforcement paths.
2. Wire main notification settings into event delivery filters.
3. Implement currently stored-only keys (`dashboardDensity`, `autoSyncSubaccounts`, `includeFriendVerseActivityInOverview`) or remove from UI until supported.

### Phase 2 (Beta-critical settings)
1. Security settings: password/session management, 2FA/passkeys.
2. Trust/privacy settings: block/mute, discoverability, data controls.
3. Notification channels: push/email/in-app granularity + quiet hours.
4. Accessibility + localization controls.

### Phase 3 (Governance and scale)
1. Settings audit log and change history.
2. Settings contract tests (frontend/backend consistency).
3. Settings migration/versioning framework.
4. Telemetry: adoption and failure rates by setting section.

---

## 11. Final Assessment
Rora currently has strong **settings persistence scaffolding** and a promising **verse-level settings subsystem**. However, for Main settings specifically, there is a notable gap between what is shown in the UI and what is enforced in product behavior.

In short:
- The infrastructure is good enough to build on.
- The enforcement layer is incomplete.
- A targeted hardening + wiring pass can move settings from "config storage" to a true beta-grade control plane.
