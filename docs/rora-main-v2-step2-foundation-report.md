# Rora Main V2 - Step 2 Foundation Build Report

## 1) What Foundation Was Established

The monolithic App.jsx orchestrator (25+ useState hooks, switch-based routing, heavy prop drilling) has been decomposed into a modular, context-driven composition model. The backend `roraArch/` boundary evolved from a passthrough re-export into a real domain architecture with separated services and models.

**Backend:**
- `roraArch/` now contains 6 domain services, 3 domain models, and a real Express controller with domain-grouped routing
- `roraShell/` preserved as legacy compatibility layer — `/shell` routes still work identically
- `/rora/main` mount point serves the new architecture path
- Foundation endpoints added for messaging, settings, and verse hub domains

**Frontend:**
- `MainContext` + `useMain()` hook replaces 25+ scattered useState hooks with organized domain state
- `MainShell` is the new composition root (App.jsx is now a 4-line wrapper)
- `MainOverlayLayer` consolidates all modal/overlay management
- `MainContent` renders domain sections via clean lookup instead of switch statements
- 4 section wrappers connect domain pages to MainContext
- 3 action modules extract business logic (friend requests, posts, search)
- `MainTopBar` and `MainNavigationDockAdapter` consume MainContext directly

## 2) What Main V2 Domains Now Have a Real Structural Home

| Domain | Backend | Frontend |
|--------|---------|----------|
| Identity / Account | `roraArch/services/identityService.js` | MainContext user state + Settings account section |
| Friends / Social | `roraArch/services/socialService.js` | `actions/friendActions.js` + FriendRequestModal |
| Feed | `roraArch/services/feedService.js` | `sections/FeedSection.jsx` + `actions/postActions.js` |
| Messaging + VC | `roraArch/services/messagingService.js` | Messages.jsx with thread layout + VC placeholder |
| Settings | `roraArch/services/settingsService.js` | Settings.jsx with 7 domain sections |
| Verse Hub | `roraArch/services/verseHubService.js` | `sections/VersesSection.jsx` |
| Overview / Dashboard | via verseHub + social endpoints | Overview.jsx with live subaccount data |
| Platform Intelligence | Settings AI section placeholder | Settings AI section + Overview card |

## 3) How Frontend Orchestration Changed

**Before:**
```
App.jsx (25+ useState, 10+ callbacks, switch-based payload, direct API calls, prop drilling to every page)
  → Feed, Messages, Verses, Overview (receive everything via props)
```

**After:**
```
App.jsx (4 lines → MainShell)
  → MainProvider (MainContext — organized domain state)
    → MainShell (composition only)
      → MainTopBar (reads context directly)
      → MainContent → section wrappers → existing pages
      → MainOverlayLayer (all overlays, reads context)
      → MainNavigationDockAdapter (reads context directly)
```

Key changes:
- State is organized by domain concern (navigation, overlays, search, feed, friends) in MainContext
- Business logic extracted into action modules (no more API calls in the shell)
- Pages receive only what they need from context or section wrappers
- Overlays are managed by a single component reading from context

## 4) How roraArch Evolved as the Main Backend Boundary

**Before:** 3 files that re-exported roraShell verbatim
**After:** Full domain architecture:

```
roraArch/
├── mainController.js     Real Express router with 6 domain sections
├── mainService.js        Barrel re-export for legacy compatibility
├── mainModel.js          Barrel re-export for legacy compatibility
├── services/
│   ├── identityService.js   (auth, profile, subaccounts)
│   ├── socialService.js     (friends, notifications)
│   ├── feedService.js       (posts, interactions, likes)
│   ├── messagingService.js  (threads, DMs, VC — foundation)
│   ├── settingsService.js   (preferences — foundation)
│   └── verseHubService.js   (verse discovery, subaccounts — foundation)
└── models/
    ├── identityModel.js     (user/profile data access)
    ├── socialModel.js       (notification/friends data access)
    └── feedModel.js         (post/interaction data access)
```

The new controller adds foundation endpoints:
- `GET /messages/threads`, `GET /messages/threads/:threadId`, `POST /messages/send`
- `GET /settings`, `POST /settings`
- `GET /verses/joined`, `GET /verses/directory`

## 5) What Legacy /shell Responsibilities Still Remain and Why

`/shell` is still the primary frontend API target. All existing frontend axios calls hit `/shell/*`. This is intentional:

- **No frontend URL migration was done** — the architecture change is structural, not contractual
- `roraShell/shellController.js` imports from `roraArch/mainService.js` (barrel), which now re-exports from the domain services
- Both `/shell` and `/rora/main` serve identical logic through different import paths
- `/shell` will naturally phase out as frontend calls migrate to `/rora/main` in future passes

## 6) What Parts Are Now Ready for Fast Assembly/Build-Out

**Ready for immediate feature depth:**
- **Messages** — Thread layout is scaffolded (sidebar + conversation). Needs: messaging data layer, thread CRUD, real-time updates, VC integration
- **Settings** — 7 domain sections scaffolded with expand/collapse. Needs: settings table, preference CRUD, actual controls per section
- **Overview / Dashboard** — Live data from verse hub endpoint. Needs: friend activity widget, quick verse switcher, richer subaccount cards
- **Verse Hub** — Section wrapper connects to Verses carousel. Needs: verse directory API, discovery/recommendation UI, subaccount quick-view
- **Feed** — Fully functional through FeedSection wrapper. Needs: friend-centered feed filtering, platform relevance
- **Friends** — Action module fully extracted. Needs: friend graph visibility, activity feed, presence

**Backend domains ready for expansion:**
- `messagingService.js` — add thread/message CRUD
- `settingsService.js` — add settings table and preference management
- `verseHubService.js` — add verse catalog, recommendations

## 7) What Major Risks or Coupling Still Remain

1. **Feed component still uses `reRender` key pattern** — works but the `clear` callback is currently a no-op in the section wrapper. Feed refresh is driven by `feedRefreshKey` counter.

2. **Verse search-to-confirm flow** — VersesSection bridges MainContext search state into the existing Verses component's prop interface. Works but creates a slight coupling between search result shape and verse confirm flow.

3. **Session/auth assumptions** — All auth still flows through `/shell/me`, `/shell/login`, `/shell/logout`. These are identity-domain concerns that could migrate to `/rora/main` but aren't urgent.

4. **roraShell barrel dependency** — `roraShell/shellController.js` imports `* as shellService from "../roraArch/mainService.js"`. The barrel re-exports all three domain services. If a name collision occurs between services, the barrel will break. Current services have no naming conflicts.

5. **Shared models coupling** — `feedModel.js` wraps `sharedModels.js`, which is also used by `verseArch`. This shared layer is fine but means feed data access isn't fully independent.

## 8) What the Next Implementation Pass Should Build Immediately

1. **Messaging data layer** — Create messages/threads tables in Supabase, implement real CRUD in `messagingService.js`, wire up the Messages UI
2. **Settings persistence** — Create main_settings table, implement preference CRUD in `settingsService.js`, wire up Settings controls
3. **Verse Hub expansion** — Build verse directory/catalog endpoint, implement verse discovery UI, add subaccount quick-view cards
4. **Friend activity feed** — Add friend activity data to Overview dashboard, implement friend graph visibility
5. **Frontend URL migration** — Start migrating frontend axios calls from `/shell/*` to `/rora/main/*` incrementally
6. **Feed filtering** — Implement friend-centered feed filtering and platform relevance signals

## 9) What the End-State Architecture Is Now Clearly Moving Toward

```
Rora Main V2 (Platform Hub)
├── Identity Layer — account, auth, profile, subaccounts
├── Social Layer — friends graph, friend requests, presence, activity
├── Feed — friend-centered, platform-relevant content
├── Messaging + VC — threads, DMs, voice channels
├── Verse Hub — discovery, recommendations, subaccount management, quick switching
├── Settings — account, privacy, notifications, social, verse prefs, AI prefs
├── Overview Dashboard — platform-wide visibility into all domains
└── Platform Intelligence — AI-powered recommendations (future)

Architecture:
  Frontend: MainContext → MainShell → Section → Domain Page
  Backend:  /rora/main → mainController → domain service → domain model → Supabase
  Legacy:   /shell → shellController → mainService (barrel) → same domain services
```

The system is no longer trapped in a monolithic shell model. Main V2 has clear domain boundaries, modular composition, organized state management, and foundation-level structural homes for every product domain outlined in the vision. The next pass can assemble real product depth without rearchitecting.
