# Hybrid Routing — Static Code Verification Brief
**Agent:** Claude Code
**Scope:** Static inspection of the hybrid routing implementation for bugs,
conflicts, and hidden failure modes. No live testing, no code changes.
**Output:** A findings report only.

---

## Context

Rora Main was migrated from a state-driven pseudo-router (`activeSection` in
`MainContext`) to a real hybrid routing system. The implementation report confirmed
4 phases completed. You are verifying the implementation is correct by reading the
code — not running it.

The intended system:
- `/main/feed`, `/main/messages`, `/main/verses`, `/main/overview` are real routes
- `/profile/:username` is a real route under the same persistent shell
- `/app` and `/main` redirect to `/main/feed`
- `MainShell` is the persistent layout — it must never unmount on section switch
- `activeSection` in `MainContext` is derived from `location.pathname`, not the
  other way around
- `sessionStorage` no longer drives section state
- All profile opens end on `/profile/:username` — no compat route
- `openProfileForUser(userId)` resolves userId → username via `/pullUser` then navigates
- `openOwnProfile()` navigates to `/profile/:ownUsername` directly
- `openProfileByUsername(username)` navigates to `/profile/:username` directly
- `ProfileSection` has two entry paths — URL params (route-driven) and context
  (legacy transition) — URL params take priority
- `returnFromProfile()` uses browser history (`navigate(-1)`) with fallback to
  `/main/feed` for direct profile visits

---

## Files to read

Read all of these in full before writing any findings:

- `rora-frontend/src/main.jsx`
- `rora-frontend/src/App.jsx`
- `rora-frontend/src/main/MainContent.jsx`
- `rora-frontend/src/main/MainContext.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/sections/ProfileSection.jsx`
- `rora-frontend/src/main/sections/FeedSection.jsx`

---

## What to check

### 1. Route structure

- Does `main.jsx` or `App.jsx` set up the layout route correctly so `MainShell`
  is the persistent parent for both `/main/*` and `/profile/:username`?
- Is `<Outlet />` placed correctly inside `MainShell` or `MainContent` so sections
  render inside the shell without remounting the shell?
- Are the redirects from `/app` and `/main` correct and using `replace` so they
  don't pollute browser history?
- Is there a catch-all route? Does it redirect correctly?
- Is `/profile/:username` a sibling of `/main/*` under the same shell layout, or
  is it nested differently in a way that would unmount the shell?

### 2. Shell persistence

- Is there any condition in `MainShell` that would cause it to unmount or
  hard-reset when the route changes between `/main/feed` and `/main/messages`
  or between `/main/*` and `/profile/:username`?
- Are there any key props on the shell or its children that would force a remount
  on route change?
- Does the `<Outlet />` render in a stable position in the JSX tree, or is it
  conditionally rendered in a way that could cause layout shifts or remounts?

### 3. activeSection derivation

- In `MainContext`, is `activeSection` derived from `useLocation()` cleanly?
- Is there any remaining code path where `setActiveSection` is called with a
  section name that doesn't match the current URL — creating a conflict between
  URL state and context state?
- Is there any `useEffect` that reads `sessionStorage` for `main.activeSection`
  on mount? If so, can it override the URL?
- Are there any consumers of `activeSection` in the shell or sections that would
  behave incorrectly if `activeSection` briefly lags behind the URL during
  a navigation?

### 4. Profile route dual-path

- In `ProfileSection`, is the URL param path (`useParams`) checked before the
  context path (`profileTargetUserId`)? If both are present simultaneously, does
  the URL param win?
- Is there a loading state that prevents the aggregate profile loader from firing
  before the resolver has finished? If the resolver is async and the aggregate
  loader reads `profileTargetUserId` from context, could it fire with a stale
  userId before the new one is set?
- Does the resolver call `GET /rora/main/profile/resolve/:username`? Confirm the
  endpoint path matches exactly what the backend registered.
- Is the canonical redirect using `replace: true`? If not, the wrong-casing URL
  gets added to browser history and back-button behavior breaks.
- Are all resolver error states handled — resolving, ready, private, not-found,
  unavailable, generic error? Is there a fallthrough case that would render nothing
  or crash?
- When `isPrivate: true`, does the component skip the aggregate loader entirely?
  If the aggregate loader fires for private profiles it will likely 403 or return
  empty data.

### 5. openProfileForUser / openProfileByUsername / openOwnProfile

- In `openProfileForUser(userId)`, is the `/pullUser` call awaited correctly
  before `navigate()` is called? If `navigate()` fires before the username is
  resolved, the URL will be `/profile/undefined`.
- Is there null/undefined handling on the username returned by `/pullUser`?
  What happens if `/pullUser` returns an unexpected shape?
- Does `openOwnProfile()` read the signed-in user's username from a reliable
  source (context, session)? Could it navigate to `/profile/undefined` if the
  own-user data hasn't loaded yet?
- Does `openProfileByUsername(username)` do any validation before navigating?
  Could an empty string or null navigate to `/profile/`?

### 6. returnFromProfile

- Is `returnFromProfile()` using `navigate(-1)` correctly? Is there a check
  for whether there is actual prior history before calling it, or does it
  blindly call `navigate(-1)` which could navigate outside the app?
- Is the fallback to `/main/feed` implemented for the case where there is no
  prior in-app history (direct profile visit)?
- Is the back button in the profile UI (`ProfileSection` or `MainShell`) wired
  to `returnFromProfile()` or still calling `setActiveSection`?

### 7. Navigation calls in MainShell

- Are all dock/bottom-nav section buttons now calling `navigate('/main/section')`?
  Are there any remaining `setActiveSection(...)` calls on dock buttons that
  should have been replaced?
- Are there any `window.location.assign` or `window.location.href` assignments
  for internal Main navigation that should have been replaced with `navigate()`?
- Is the verse settings CTA navigating to `/main/verses` correctly?
- Are inbox/notification open-target navigations route-aware or still using
  `setActiveSection`?

### 8. FeedSection profile opens

- In `FeedSection`, when a comment author or post author card is clicked, does
  it call `openProfileByUsername` when username is available or fall back to
  `openProfileForUser(userId)` when only userId is present?
- Is there any place in `FeedSection` where a profile open navigates directly
  without going through the context helpers — bypassing the canonical URL?

### 9. Edge cases

- What happens if a user navigates to `/profile/:username` without being logged
  in? Is auth protection applied to the profile route?
- What happens if `/pullUser` fails (network error, 404) inside
  `openProfileForUser`? Is the error caught and handled gracefully, or does it
  silently fail and navigate to `/profile/undefined`?
- Is there any place where `profileTargetUserId` is set in context but the route
  is NOT updated to `/profile/:username`? That would mean the profile renders
  without a URL, breaking refresh and sharing.
- Does `MainContent.jsx` render anything when the route is `/profile/:username`,
  or does the `<Outlet />` correctly render `ProfileSection` instead?

---

## Output format

```
# Hybrid Routing Static Verification Report

## Summary
[Overall assessment — is the implementation correct, or are there bugs?]

## Confirmed Correct
[List each check that passed with a one-line explanation]

## Bugs Found
[For each bug:]
- Severity: critical / high / medium / low
- File: path/to/file.jsx
- Line: approx line number
- Description: what is wrong
- Why it fails: what the user would observe
- Suggested fix: minimal code change to resolve it

## Conflicts Found
[Anything where two parts of the system contradict each other]

## Warnings
[Things that are not bugs but could become problems — missing null checks,
potential race conditions, brittle assumptions]

## Verdict
PASS — implementation is correct and ready for live testing
NEEDS FIXES — implementation has bugs that must be resolved first
```

Do not make any code changes. Report only.