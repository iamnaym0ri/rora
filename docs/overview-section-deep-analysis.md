# Rora Main Overview Section: Deep Technical Analysis

## Scope
- Focus area: the **Overview feature inside Rora Main**.
- Included:
  - Active frontend implementation (`OverviewSection` in Main shell)
  - Backend routes/contracts/services/models that power Overview and cockpit behavior
  - Interactions with Verse systems and how Verse systems affect Overview
  - Legacy/parallel Overview path still present in code
- Excluded:
  - Non-overview sections except where they are directly affected by cockpit-side data/actions

## Executive Summary
- The active Overview feature is now a **cockpit/constellation UI** (`/rora/main/cockpit` + `/rora/main/verses/metadata`), not the older aggregated dashboard payload (`/rora/main/overview`).
- Overview is tightly coupled to `verse_sub_accounts` and per-verse metadata/panel registries.
- Overview mutates subaccount state (default/pin/deactivate/slot order) via dedicated cockpit endpoints.
- There are two parallel "default/pin" systems in backend:
  - Cockpit system: `verse_sub_accounts.is_default/is_pinned/display_slot`
  - Recommendation/settings system: `rora_main_settings.settings.verses.defaultVerse` and `settings.platform.quickSwitchPinnedVerses`
  - These can drift because they are not automatically synchronized.

---

## 1) Active Frontend Overview Architecture

### Entry and section wiring
- Main app renders `MainShell` (`rora-frontend/src/App.jsx`).
- Section switching is handled by `MainContent`:
  - `overview -> OverviewSection` (`rora-frontend/src/main/MainContent.jsx`).
- Bottom dock includes `overview` item in `MainShell`.

### Top shell behavior relevant to Overview
- Shell metadata for `overview`:
  - title suffix: `Overview`
  - top search placeholder: `Search users`
  - search mode: `users`
- Result: Overview top search does not search verses; it reuses user search behavior.

### OverviewSection state model
File: `rora-frontend/src/main/sections/OverviewSection.jsx`

Core state:
- `metaMap`: merged verse metadata map
- `cockpit`: `{ visible, overflow, deactivated }`
- `selectedSubId`, `selectedPanelKey`
- UI controls: `showOverflow`, `editMode`, `slotDraft`, `menuOpen`, `deactivatePrompt`
- Action states: `savingSlots`

Load sequence:
1. `GET /rora/main/verses/metadata`
2. `GET /rora/main/cockpit`
3. Select first available subaccount from visible/overflow/deactivated
4. Seed slot draft from current visible lineup

Normalization:
- `normalizeCockpit` ensures arrays are present for visible/overflow/deactivated.
- `visibleSlots` pads to exactly five orbit slots with null placeholders.

### Rendering composition
- Header: "Overview Cockpit" + subtitle.
- Left panel (`main-cockpit-orbit`):
  - Main account core in center
  - 5 orbit slots positioned with fixed coordinates (`slot-1..slot-5`)
  - Overflow count button appears if overflow exists
- Right panel (`main-cockpit-detail`):
  - Selected subaccount name/display
  - Action menu (`Set Default`, `Pin/Unpin`, `Deactivate`)
  - Detail renderer based on verse key
  - State strip (panel buttons) based on `selectedSubaccount.panels`
  - Optional overflow/deactivated list
- Bottom:
  - Edit slots toggle
  - Reorder form (5 selects)
  - Deactivation modal

### Renderer and panel registry usage
- Slot/detail renderer resolution from frontend renderer registry:
  - `resolveCockpitSlotRenderer(verseKey)`
  - `resolveCockpitDetailRenderer(verseKey)`
- Panel buttons/icons come from panel objects returned by backend cockpit payload.
- `PANEL_ICON_MAP` supports many icons, but no explicit `Car` mapping.
  - If a panel icon key is unknown, Overview falls back to `Circle`.

### Active frontend actions -> backend endpoints
- Save slot layout: `POST /rora/main/cockpit/slots`
- Set default: `POST /rora/main/cockpit/default`
- Toggle pin: `POST /rora/main/cockpit/pin`
- Deactivate: `POST /rora/main/cockpit/deactivate`
- No frontend call for `POST /rora/main/cockpit/reactivate` (endpoint exists but unused in this UI).

---

## 2) Overview UI/CSS Structure

File: `rora-frontend/src/main/main.css`

Key classes:
- `main-cockpit-layout`: 2-column grid (orbit + detail)
- `main-cockpit-orbit`: large radial panel with visual constellation styling
- `main-account-core`: central main account sphere
- `main-orbit-slot`: absolute slot anchors for 5 positions
- `vf-cockpit-slot`: circular subaccount slot widget style
- `main-cockpit-detail`: right command/detail pane
- `main-state-strip`: panel tabs
- `main-overflow-panel`, `main-cockpit-slot-edit-grid`, modal controls

Responsive:
- At <=1180px, cockpit grid collapses to single column through shared layout media rule.
- Slot edit grid also collapses to single column on smaller screens.

---

## 3) Backend Route Surface for Overview

File: `backend-logic/roraArch/mainController.js`

Routes directly relevant to Overview:
- `GET /rora/main/cockpit`
- `POST /rora/main/cockpit/default`
- `POST /rora/main/cockpit/pin`
- `POST /rora/main/cockpit/deactivate`
- `POST /rora/main/cockpit/reactivate`
- `POST /rora/main/cockpit/slots`
- `GET /rora/main/verses/metadata` (used by Overview UI for identity skinning)

Legacy Overview route still present:
- `GET /rora/main/overview` -> `verseHub.getOverview` (not used by active `OverviewSection`)

Auth behavior:
- `requireAuth` verifies `req.session.user` and mirrors to `req.user`.
- Cockpit route handler uses `req.session.user.id` directly; most other services use `req.user.id`.

---

## 4) Cockpit Contract Logic (Primary Backend for Active Overview)

File: `backend-logic/roraArch/contracts/subaccountCockpit.js`

### Data source and shaping
- Reads all subaccounts from `verse_sub_accounts` for current user.
- For each subaccount:
  - Loads verse metadata (`getVerseMetadata`)
  - Loads per-verse panel definitions (`getPanelsForVerse`)
  - Builds snapshot object with:
    - identity fields (`verseKey`, `verseName`, `fontClass`, `accentColor`, `iconUrl`)
    - subaccount profile/settings passthrough
    - state flags (`isDefault`, `isPinned`, `displaySlot`, `deactivatedAt`)
    - computed `state`: active / pinned / default / deactivated
    - panel list + activity/deactivation meta

### Sorting and partitioning
- Sort order:
  1. Active before deactivated
  2. Numeric `display_slot` first (ascending)
  3. Default before non-default
  4. Pinned before non-pinned
  5. Newer `lastActiveAt` first
- Splits into:
  - `visible`: first 5 active
  - `overflow`: remaining active
  - `deactivated`
- Then forces `visible.displaySlot = index` in response.

### Cockpit action semantics
- `setDefault(userId, subaccountId)`:
  - Clears existing `is_default=true` for user
  - Sets selected row `is_default=true`
- `togglePin(userId, subaccountId)`:
  - Reads current `is_pinned`, flips boolean
- `deactivateSubaccount(...)`:
  - Sets `deactivated_at` timestamp
  - Clears `is_default` and `is_pinned`
  - Stores deactivation meta into `acc_settings.deactivation`
- `reactivateSubaccount(...)`:
  - Clears `deactivated_at`
  - Removes deactivation metadata from `acc_settings`
- `updateSlotOrder(userId, slotMap)`:
  - Iterates each mapping and updates `display_slot`
- `touchSubaccountActivity(subaccountId)` exists but has no callsites in roraArch.

---

## 5) Verse Metadata Coupling in Overview

### Backend registry
File: `backend-logic/roraArch/contracts/verseMetadataRegistry.js`

- Overview relies on verse metadata for display identity:
  - `displayName`, `fontClass`, `iconUrl`, `accentColor`
- Metadata table: `verse_metadata`
- Cached in-memory for 5 minutes.
- If DB call fails and cache exists, stale cache is reused.

### Frontend merge behavior
File: `rora-frontend/src/main/utils/verseVisuals.js`

- Frontend merges backend metadata with local fallback map (`FALLBACK_VERSE_META`).
- Fallback includes local hero/image/font/accent descriptors for known verses.
- Ensures UI can still render verse identity even with incomplete backend metadata.

---

## 6) Per-Verse Panel System in Overview

### Backend source of truth
File: `backend-logic/roraArch/contracts/statePanelRegistry.js`

- Defines panel sets by verse (`aesthetics`, `anime`, `tech`, `car`).
- Each panel includes:
  - `panelKey`, `label`, `icon`
  - `dataSourceKey`
  - render capabilities (`layout`, badges, expand target)
  - `displayOrder`

### How Overview uses panels today
- Cockpit payload includes panel definitions per subaccount.
- Frontend renders state-strip buttons from those panel objects.
- Selecting a panel currently changes local detail view context, but no panel-specific data fetch is triggered from OverviewSection.
- Detail renderer currently shows mostly profile/bio placeholder content (`CockpitDetailPanel` family).

---

## 7) Legacy Overview Path (Still in Code)

### Frontend legacy dashboard
File: `rora-frontend/src/pages/Overview.jsx`

- Calls `GET /rora/main/overview` and renders metric cards/recommendation/social stacks.
- Includes quick actions that can route to sections/routes/verse.
- Not used by current main shell entry (`App.jsx` renders `MainShell` only).

### Legacy payload builder
File: `backend-logic/roraArch/services/verseHubService.js` (`getOverview`)

- Builds broad aggregate payload from recommendation snapshot + notifications + messaging.
- Includes:
  - account info
  - metrics
  - joined/recommended verses
  - recommendation buckets
  - subaccount summary block
  - social highlights
  - `whatMattersNext`
  - `quickActions`

Note:
- This legacy endpoint is still useful for compatibility and likely historical UI, but the active Overview cockpit no longer consumes it.

---

## 8) Verse Interaction Model (Overview <-> Verse)

## 8.1 How Verse system drives Overview
- Joining verses creates rows in `verse_sub_accounts` (through verse join/subaccount creation path).
- Overview cockpit visibility and state are derived from these rows.
- Verse metadata registry skins each subaccount identity.
- Panel registry defines what controls/panels each verse exposes in Overview.

## 8.2 How Overview actions affect Verse-adjacent behavior
- Deactivation in cockpit sets `deactivated_at`; multiple services filter on active subaccounts:
  - joined-verse feed (`contentDeliveryService`) filters `deactivated_at is null`
  - Look Into summary (`lookIntoService`) filters `deactivated_at is null`
  - metadata member count refresh ignores deactivated subaccounts
  - profile aggregate counts in main controller queries filter deactivated rows
- Therefore, deactivating via Overview changes what appears in feed/messages/profile-derived counts.

## 8.3 Recommendation ecosystem tie-in (legacy overview and broader system)
- Legacy `/overview` uses `buildRecommendationSnapshot`.
- Snapshot uses:
  - joined subaccounts
  - friend participation
  - verse feed/activity events
  - user settings intelligence state
- This is the heavy verse-intelligence layer for overview/recommendations, distinct from cockpit contract.

---

## 9) Data Tables and Stores Implicated by Overview Logic

Direct cockpit path:
- `verse_sub_accounts` (core subaccount state)
- `verse_metadata` (identity skinning)

Indirect/legacy overview path:
- `rora_main_settings` (intelligence/default/pinned context for recommendation snapshot)
- `friends` + `notifications`
- messaging tables through `messagingModel`:
  - `main_message_threads`
  - `main_message_participants`
  - `main_messages`
- verse event streams:
  - `verse_feed_events`
  - `verse_activity_events`

Fallback stores (when enabled by env):
- `settingsModel` can fall back from DB to runtime store file
- `messagingModel` can fall back from DB to runtime store file
- This can affect consistency of legacy overview metrics/signals in degraded schema environments.

---

## 10) Important Behavioral Findings and Gaps

1. **Two default/pin authorities can diverge**
- Cockpit endpoints mutate `verse_sub_accounts.is_default/is_pinned`.
- Verse hub/settings endpoints mutate `rora_main_settings.settings.verses.defaultVerse` and `platform.quickSwitchPinnedVerses`.
- No automatic synchronization path is visible between them.

2. **Reactivation endpoint exists but active Overview UI does not expose it**
- `POST /rora/main/cockpit/reactivate` is implemented.
- `OverviewSection` only exposes Deactivate in UI menu.

3. **Slot ordering update has no transactional/uniqueness guard**
- `updateSlotOrder` loops updates one by one.
- No explicit prevention of duplicate slot assignments or stale slots on non-mentioned rows.

4. **Cockpit metadata hydration is N+1**
- `buildCockpitData` calls `getVerseMetadata` per subaccount inside loop.
- Metadata registry has cache, but loop still serially awaits per row.

5. **Panel data model is richer than active panel rendering**
- Panel definitions include `dataSourceKey` and render capabilities.
- Active Overview panel switching is mostly local context; no panel-specific data loading pipeline in `OverviewSection`.

6. **Car icon mapping mismatch in frontend icon map**
- Panel icon key may be `Car` from panel registry, but `PANEL_ICON_MAP` in OverviewSection has no `Car`.
- UI falls back to `Circle`.

7. **Legacy `/overview` metric naming mismatch**
- `countUnreadThreads` currently sums unread messages across threads (`reduce unreadCount`) rather than count of threads containing unread.
- Returned metric field is labeled `unreadMessageThreads`.

8. **Legacy frontend artifacts still present**
- `pages/Overview.jsx`, old adapters (`getMainPayload`, `MainTopBar`, `MainNavigationDockAdapter`) remain in code but are not the active app shell path.

---

## 11) Practical Interpretation of Current Overview Design

- The current Overview section in Main is a **subaccount control cockpit** first, not an analytics dashboard.
- Its primary responsibilities are:
  - presenting subaccount topology (visible/overflow/deactivated)
  - selecting an active subaccount context
  - mutating subaccount control-plane flags and layout
- Verse content intelligence (recommendation-heavy aggregate) exists in parallel (`/overview`) and can be considered a secondary/legacy overview lane.

---

## 12) Code Path Index (Quick Reference)

Frontend (active):
- `rora-frontend/src/main/sections/OverviewSection.jsx`
- `rora-frontend/src/main/MainContent.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/contracts/rendererRegistry.js`
- `rora-frontend/src/main/components/renderers/RendererFamilies.jsx`
- `rora-frontend/src/main/main.css`

Frontend (legacy/adapter paths):
- `rora-frontend/src/pages/Overview.jsx`
- `rora-frontend/src/main/getMainPayload.jsx`
- `rora-frontend/src/main/components/MainTopBar.jsx`
- `rora-frontend/src/main/components/MainNavigationDockAdapter.jsx`

Backend:
- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/contracts/subaccountCockpit.js`
- `backend-logic/roraArch/contracts/statePanelRegistry.js`
- `backend-logic/roraArch/contracts/verseMetadataRegistry.js`
- `backend-logic/roraArch/services/verseHubService.js` (`getOverview`)
- `backend-logic/roraArch/services/recommendationService.js`
- `backend-logic/roraArch/models/verseHubModel.js`
- `backend-logic/roraArch/models/settingsModel.js`
- `backend-logic/roraArch/models/messagingModel.js`

