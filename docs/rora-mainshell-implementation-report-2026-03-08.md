# Rora MainShell Implementation Report (2026-03-08)

## Scope
This report consolidates two completed workstreams:
1. Default Verse Priority + Pin Workbench Alignment (backend + `src/main/*` frontend scope).
2. Navbar Search Results upgrade for Users + Verses (privacy gating + UI/UX overhaul + legacy gif verse cards).

## Workstream 1: Default Verse Priority + Pin Workbench Alignment

### 1) Canonical priority ordering
Implemented canonical ordering model:
- With valid default: `default -> favourites -> pinned -> remaining`
- Without default: `favourites -> pinned -> remaining`

Applied in:
- Backend recommendation snapshot ordering for `joinedVerses` and `subaccountPanel` in `backend-logic/roraArch/services/recommendationService.js` (`rankByMainPriority`, sorting at lines 102, 547, 589).
- MainShell joined verse sorting/context load in `rora-frontend/src/main/MainShell.jsx` (`loadVerseSettings` at line 549, context memo at line 725).
- Verse settings joined list hook in `rora-frontend/src/main/verseSettings/hooks/useJoinedVerseList.js` (line 28+).
- Verse Hub carousel ordering in `rora-frontend/src/main/sections/VersesSection.jsx` (`priorityConfig` + sorted carousel at lines 306, 329).

### 2) Default/pin sync hardening
Added server-side mirroring so settings-state and cockpit flags stay aligned:
- Mirror helpers in `backend-logic/roraArch/models/verseHubModel.js`:
  - `withSubaccountTableFallback` (line 101)
  - `mirrorDefaultVerseFlag` (line 131)
  - `mirrorPinnedVerseFlag` (line 175)
- Applied from verse settings endpoints in `backend-logic/roraArch/services/verseHubService.js`:
  - `setDefaultVerse` mirror call (line 351)
  - `updatePinnedVerse` mirror call (line 396)

### 3) Pinned Quick Access Workbench
Added global pinned quick-access strip for `feed/messages/verses/overview`:
- MainShell always preloads verse settings context silently on mount in `MainShell.jsx` (`loadVerseSettings`, line 549 and mount effect).
- Workbench UI added in `MainShell.jsx` (line 854+), including:
  - persisted pinned-order chips
  - direct verse entry
  - default tag when pinned verse is also default
  - manage action to open verse settings drawer
- Responsive/workbench layout styles in `rora-frontend/src/main/main.css` (`.main-pinned-workbench*`, `.has-workbench`, line 92+).
- Shared section props plumbing in `rora-frontend/src/main/MainContent.jsx` (line 17).

### 4) Feed default prioritization (balanced 60/40)
Implemented deterministic batch blending pattern `D,D,D,O,O` in:
- `rora-frontend/src/main/sections/FeedSection.jsx`
  - `DEFAULT_BLEND_PATTERN` (line 25)
  - `blendDefaultPriorityBatch` (line 204)
  - applied to initial and appended packets (line 932)

### 5) Messages Look Into default-first behavior
Implemented default-aware sorting and auto-open behavior in:
- `rora-frontend/src/main/messages/MessagesSection.jsx`
  - default-aware sort in `buildLookIntoRows` (line 300)
  - auto-open first previewable thread when entering Look Into with no active look-into thread (line 1154)

### 6) Verse Hub + Overview labels and selection
Implemented default-first/labels and endpoint alignment:
- Verse Hub:
  - default-aware ordering (`priorityConfig`) and `Default` chip in
    `rora-frontend/src/main/sections/VersesSection.jsx` (lines 306, 646).
- Overview:
  - default-aware initial selection in
    `rora-frontend/src/main/sections/OverviewSection.jsx` (`pickInitialSelection`, line 165; `selectionPriority`, line 1370).
  - switched actions to verse settings endpoints:
    - `/rora/main/verses/subaccounts/default` (line 1895)
    - `/rora/main/verses/subaccounts/pin` (line 1910)
  - added `Default` label chip (line 2186).

### 7) Shared priority utility
Added reusable priority utility module:
- `rora-frontend/src/main/utils/versePriority.js` (line 1).

## Workstream 2: Navbar Search Results (Users + Verses)

### A) User search privacy and action model
Implemented privacy-aware behavior so private accounts are not openable unless already friends:
- Backend visibility behavior updated in
  `backend-logic/roraArch/contracts/profileVisibility.js`:
  - `canViewUserProfile` now treats `private` as friend-gated (lines 14, 37).
- Backend `/rora/main/pullUser` response enriched in
  `backend-logic/roraArch/services/identityService.js`:
  - added profile visibility + relationship context + request state (`getRelationshipContext`, line 170)
  - response now includes `profileVisibility`, `isPrivate`, `isFriend`, `requestState`, `canOpenProfile` (lines 205+).

User-result behavior in navbar (`rora-frontend/src/main/MainShell.jsx`):
- `getUserSearchUiState` enforces clickable/openable only for public/friend/self (line 477).
- Private non-friend rows are non-clickable with only `Send Friend Request` action.
- Outgoing/incoming pending states mapped to disabled button labels.
- `sendSearchFriendRequest` uses existing `/rora/main/notifications` flow, then closes dropdown on success with toast (line 512).

### B) User result row UX refresh
Rebuilt user result rows to full-width, taller layout with stronger hierarchy:
- New row structure in `MainShell.jsx` (line 906+):
  - left: avatar + text stack
  - top line: username
  - bottom line: display name
  - right: action button only for private non-friend rows
- Styling in `rora-frontend/src/main/main.css`:
  - `.main-search-user-list`, `.main-search-user-row`, `.main-search-user-action-btn` (line 462+)
  - clickable-row hover highlight for openable users
  - private rows keep action affordance on button only

### C) Verse search instant narrowing + legacy gif cards
Switched verse navbar search to metadata-driven as-you-type narrowing with gif-backed cards:
- Added gif map in `MainShell.jsx` (`VERSE_SEARCH_GIF_MAP`, line 51) using existing assets.
- Metadata preload from `/rora/main/verses/metadata` for verse mode via `loadVerseSearchMetadata` (line 234).
- `runSearch` now supports verse instant filtering via local metadata scoring (`modeOverride: "verses"`, line 406).
- Stable ordering: best match score first, then alphabetical.
- Verse results render as wide gif cards in `MainShell.jsx` (line 980+), clicking navigates directly into verse.
- Card styles in `main.css` (`.main-search-verse-card*`, line 566+).

## Verification
Executed successfully:
- `npm --prefix backend-logic run -s check:syntax`
- `npm --prefix rora-frontend run -s build`

Both workstreams were validated with these checks after implementation changes.

## Notes
- `rora-frontend/src/main/verseSettings/components/LeaveVerseModal.jsx` was already dirty in the working tree before this pass and was not reverted.
- Additional unrelated dirty files in the repository were preserved.
