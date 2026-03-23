# Rora Main Hybrid Routing Architecture Report

Date: 2026-03-22

## Scope

This report evaluates whether Rora Main should stay on its current shell-only navigation model or move to a hybrid model where the shell remains persistent but major sections and profiles get real routes.

## Current State

Rora already uses React Router at the app boundary in `rora-frontend/src/main.jsx`, but Main itself is not route-driven.

- `/app` mounts the whole Main surface through `rora-frontend/src/App.jsx`.
- Inside Main, section switching is driven by `activeSection` state in `rora-frontend/src/main/MainContext.jsx`.
- That `activeSection` value is also persisted in `sessionStorage` under `main.activeSection`.
- `rora-frontend/src/main/MainContent.jsx` chooses the rendered section component entirely from that in-memory section key.
- `rora-frontend/src/main/MainShell.jsx` bottom-dock navigation calls `setActiveSection(...)` and `openOwnProfile()` instead of navigating to browser routes.
- Profile opening is currently user-id driven through `openProfileForUser(...)` in `rora-frontend/src/main/MainContext.jsx`.
- Username resolution already exists, but only as an API lookup flow through `/rora/main/pullUser`, for example in `rora-frontend/src/main/MainShell.jsx` and `rora-frontend/src/main/sections/ProfileSection.jsx`.

Important comparison point:

- Verse surfaces already behave much closer to the target architecture. `rora-frontend/src/verseNav.jsx` runs a persistent verse shell with real nested routes like `feed`, `messages`, `profile/:id`, `news`, and `settings`.

That means Main is currently the architectural outlier.

## Recommendation

Rora Main should move to a hybrid routing model:

- keep a persistent Main shell
- route major page-level surfaces
- keep transient UI state local

Recommended route shape:

- `/main/feed`
- `/main/verses`
- `/main/messages`
- `/main/notifications` or `/main/overview` depending on the product naming decision
- `/profile/:username`

If username mutability is a serious concern, the safer canonical form is:

- `/profile/:username/:userId`
- or `/u/:username-:userId`

## Why The Hybrid Model Fits Rora

### Advantages

- Real deep links for major Main surfaces.
- Browser refresh lands the user back on the correct section instead of whatever `sessionStorage` and local state reconstruct.
- Back and forward navigation start working as navigation instead of as partial shell memory.
- Search, mentions, inbox events, comment author clicks, and shared links can resolve to durable destinations.
- Profile URLs become shareable and human-readable.
- Main becomes more consistent with the existing Verse architecture in `rora-frontend/src/verseNav.jsx`.
- Analytics and debugging improve because location becomes explicit instead of inferred from internal state.
- The shell can still preserve app-like chrome, overlays, composer behavior, and common background treatment.

### Disadvantages

- The migration is not a rename. Main currently has a real internal navigation system, so introducing browser routes means replacing an already-established control path.
- Some state that currently survives section switches may be lost unless intentionally preserved or hoisted.
- `openProfileForUser(...)`, `openOwnProfile()`, and `returnFromProfile()` need to be redesigned because they currently mutate section state, not URL state.
- Search and mention flows are currently user-id-first and exact-lookup-based; those flows will need a canonical route resolver to support username URLs cleanly.
- Browser-route correctness will expose hidden assumptions in components that currently rely on Main context being the only source of truth.
- If usernames are mutable, `/profile/:username` by itself creates redirect and canonicalization work.

## Recommended Boundary

Page-level state should move into routes:

- current section
- currently viewed profile identity
- routeable search/open targets
- direct navigation targets coming from inbox, search, mentions, and comment/profile clicks

Local/transient UI should stay as component or context state:

- composer open/closed
- support rail state
- drawers and tablet panels
- reply composers
- expanded comment trees
- share modal
- delete selection mode
- local filter chips inside a page

That boundary keeps the shell fast without forcing the router to manage every small interaction.

## Work Required

### Workstream 1: Introduce Main Routes

Current issue:

- Main only mounts at `/app`.

Required work:

- convert `/app` into a nested Main route, for example `/main/*`
- add route entries for each major Main surface
- keep `/app` as a temporary redirect for backward compatibility
- decide whether Overview stays as `/main/overview` or is renamed to `/main/notifications`

Files likely affected:

- `rora-frontend/src/main.jsx`
- new route wrapper for Main, or a refactor inside `rora-frontend/src/App.jsx`

### Workstream 2: Replace Internal Section Routing

Current issue:

- `activeSection` in `rora-frontend/src/main/MainContext.jsx` is acting as a second router.

Required work:

- stop treating `activeSection` as the primary source of navigation truth
- derive current section from `location.pathname`
- replace `setActiveSection(...)` navigations with route navigations
- retain non-route shell state in context
- remove or downgrade the current `sessionStorage` dependency for section persistence

Files likely affected:

- `rora-frontend/src/main/MainContext.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/MainContent.jsx`
- `rora-frontend/src/main/components/MainNavigationDockAdapter.jsx`
- `rora-frontend/src/main/components/MainTopBar.jsx`

### Workstream 3: Add Profile Routes By Username

Current issue:

- Main profile navigation is currently user-id based through `profileTargetUserId`.
- Username resolution exists only as API lookup logic through `/rora/main/pullUser`.

Required work:

- add a route for `/profile/:username`
- decide whether to use username-only or username-plus-id canonical URLs
- update profile loading so it can resolve the profile target from URL params
- add canonical redirect behavior if the typed username casing or slug is not the canonical one
- preserve current privacy and blocked-user behavior after route resolution

Files likely affected:

- `rora-frontend/src/main/sections/ProfileSection.jsx`
- `rora-frontend/src/main/MainContext.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `backend-logic/roraArch/services/identityService.js`
- possibly a dedicated route-resolver endpoint if `/pullUser` should not stay the canonical public lookup path

### Workstream 4: Redesign Navigation Helpers

Current issue:

- helper APIs like `openProfileForUser(...)`, `openOwnProfile()`, `returnFromProfile()`, and `openVerseHubFor(...)` are state-mutation helpers rather than route helpers.

Required work:

- convert these helpers to route-aware navigation helpers
- keep them as a shared abstraction so section components do not need raw route logic everywhere
- preserve current call sites for comments, feed author cards, search results, inbox actions, and friends lists
- decide what should happen to `profileReturn` once browser history becomes the primary return mechanism

Files likely affected:

- `rora-frontend/src/main/MainContext.jsx`
- all Main sections that call profile-open helpers

### Workstream 5: Search, Mentions, Inbox, And Notification Deep Links

Current issue:

- Main search currently does exact user lookup via `/rora/main/pullUser` in `rora-frontend/src/main/MainShell.jsx`.
- Mention profile opens in `rora-frontend/src/main/sections/ProfileSection.jsx` still open by user id.
- Inbox intent handling in Main currently depends on internal section switching.

Required work:

- route search results to `/profile/:username`
- make mention clicks route to canonical profile URLs
- make inbox actions route to the proper section/profile target
- verify that blocked/private profiles still fail safely
- add route-safe handling for cases where the target user no longer exists

Files likely affected:

- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/sections/ProfileSection.jsx`
- any inbox intent plumbing in Main

### Workstream 6: Preserve Shell Behavior

Current issue:

- Main has a large amount of UI state that should not be promoted to the URL.

Required work:

- keep the persistent chrome mounted across Main routes
- ensure the composer overlay still opens globally
- keep support rail behavior tied to section context
- preserve verse-priority context and background transitions across route changes where appropriate
- review whether some page-local state should intentionally reset on route change

Files likely affected:

- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/support/MainSupportContext.jsx`
- composer and background management surfaces

### Workstream 7: Backward Compatibility And Redirects

Current issue:

- existing internal navigation assumptions and old links will otherwise break.

Required work:

- redirect `/app` to the new canonical Main landing route
- decide whether `/app/profile` style aliases are needed during migration
- introduce profile canonical redirects if usernames change or casing differs
- make sure old stateful navigation callers still land on valid routes during the transition

## Suggested Migration Order

### Phase 1

- add route structure without changing section components
- keep Main shell persistent
- map route -> section and section -> route
- add `/app` redirect to the new entry route

### Phase 2

- migrate bottom dock and top-level Main navigation to routes
- keep current helper names but route them internally

### Phase 3

- introduce `/profile/:username` resolution
- migrate search, mention, comment-author, and friend-list entry points to canonical profile URLs

### Phase 4

- delete `sessionStorage` section persistence
- simplify `profileReturn` and other state-based navigation leftovers
- remove dead compatibility code

## Main Technical Risks

- accidental loss of shell-local state during route transitions
- inconsistent route/state sources of truth during migration
- username route breakage if canonicalization is weak
- hidden assumptions around profile privacy, friend gating, or blocked-user access
- regressions in deep-link handling from inbox/search/comment flows

## What Does Not Need To Change

- the general visual shell concept
- persistent composer overlay behavior
- support rail being shell-scoped
- local expand/collapse UI state that is not meaningful as a URL
- Verse routing architecture, except for consistency review

## Preferred End State

Rora should end up with:

- one persistent Main shell
- real page routes for major Main surfaces
- canonical profile URLs by username
- route-aware helper APIs
- local state reserved for ephemeral UI only

That gives Rora the app feel of the current shell without keeping Main on a private routing system forever.

## Fixed

- None. This report is architectural analysis only.

## Partially Fixed

- Rora already has the outer React Router scaffold in `rora-frontend/src/main.jsx`.
- Verse navigation already demonstrates the target hybrid pattern in `rora-frontend/src/verseNav.jsx`.

## Deferred

- No frontend or backend routing changes were implemented in this pass.
- No canonical profile URL resolver was added in this pass.
- No migration code was added for Main context or dock navigation in this pass.

## Audit Mismatch

- Main is not currently hybrid-routed. It is router-mounted at `/app`, but inside that boundary it is still primarily driven by `activeSection` state and `profileTargetUserId`.
- Profile navigation is not currently URL-addressable by username.
- Current user search and mention-open flows still resolve profiles through identifier lookup and internal context navigation instead of canonical profile routes.

## Verification

- Static code inspection only.
- Files inspected for this report:
  - `rora-frontend/src/main.jsx`
  - `rora-frontend/src/App.jsx`
  - `rora-frontend/src/main/MainContext.jsx`
  - `rora-frontend/src/main/MainContent.jsx`
  - `rora-frontend/src/main/MainShell.jsx`
  - `rora-frontend/src/main/sections/ProfileSection.jsx`
  - `rora-frontend/src/verseNav.jsx`
  - `backend-logic/roraArch/services/identityService.js`
