# Share System Real Profile Guest Mode — 2026-04-08

## Scope

Targeted correction pass for `docs/parking3.md`.

This pass focused on:

- replacing the fake public profile share page with the real profile page in guest/share mode
- keeping content shares auth-first with real deep-link continuation
- incrementing share counts on real outbound external share actions
- fixing the login/session persistence issue at the source

This pass did not redesign board shares or the broader share architecture.

---

## Fixed

### 1. Shared profile links now land on the real profile page

Old behavior:

- `/s/profile/...` resolved into a separate custom public profile-share page inside `ShareLandingPage`

New behavior:

- `/s/profile/...` now resolves and redirects into the actual `/profile/:username` route
- signed-out visitors land on `/profile/:username?share=1`
- signed-in visitors land on `/profile/:username`

Implementation:

- `rora-frontend/src/pages/ShareLandingPage.jsx`
- `rora-frontend/src/pages/ProfileRouteEntry.jsx`
- `rora-frontend/src/main.jsx`

Result:

- the fake public profile-share architecture is bypassed
- the real profile route/component/layout is now the shared-profile experience

### 2. The real profile page now supports guest/share mode

New guest/share mode behavior:

- public profile view is allowed
- scrolling is allowed
- public Main content on the page is visible
- interactions are auth-gated behind a modal

Blocked interactions now open the auth modal instead of executing:

- follow / friend request
- message
- opening content into the focused post view
- like
- replies expansion
- post share actions
- Saved tab

Top-right chrome behavior:

- guest/share mode now swaps the right island to `Sign Up` / `Log In`
- signed-in controls like inbox/create/verse settings are hidden in that mode

Implementation:

- `rora-frontend/src/main/sections/ProfileSection.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/main.css`

### 3. Real profile page now has a public-safe backend path for guest mode

Added public-safe profile read routes so the real profile page can render without weakening the existing authenticated profile contracts:

- `GET /rora/main/profile/public/resolve/:username`
- `GET /rora/main/profile/public/:userId`

These routes:

- resolve the canonical username
- enforce public profile visibility
- return outsider/public aggregated profile data
- return only public Main content rows

Implementation:

- `backend-logic/roraArch/mainController.js`

### 4. External share actions now increment persisted share count

Old behavior:

- share-open attribution existed on public `/s/...` open
- outbound share actions from the in-app share sheet did not reliably increment share count

New behavior:

- real outbound actions now increment the share counter for supported content

Covered actions:

- Copy Link
- Email
- X
- Reddit
- Copy for Discord

Scope:

- `post`
- `verse-post`

Not applied to:

- profiles
- boards

Implementation:

- frontend trigger: `rora-frontend/src/main/components/ShareSheetModal.jsx`
- backend endpoint: `POST /rora/main/feed/share/external`
- backend validation: `backend-logic/roraArch/schemas/externalShareSchema.js`
- backend service: `backend-logic/roraArch/services/feedInteractionService.js`
- route wiring: `backend-logic/roraArch/mainController.js`

### 5. Login/session persistence root cause was fixed

Root cause addressed:

- password login rotated/regenerated the session and returned immediately without explicitly persisting the session before the redirect/navigation chain
- signup-complete / oauth-complete session creation had the same persistence gap inside the shared session-creation helper

Fix:

- manual login now persists the regenerated session before returning success
- auth onboarding account-creation session helper now also persists the session before returning

Frontend cleanup:

- removed redundant `setAuthedUser`/`refreshUser` churn after successful login/signup completion flows where the authenticated user was already available from the response path

Implementation:

- `backend-logic/roraArch/services/identityService.js`
- `backend-logic/roraArch/services/authOnboardingService.js`
- `rora-frontend/src/pages/Login.jsx`
- `rora-frontend/src/pages/Register.jsx`
- `rora-frontend/src/pages/RegisterComplete.jsx`
- `rora-frontend/src/pages/Components/form.jsx`

---

## Partially Fixed

### 1. Guest profile shell keeps the real profile layout, but not every shell affordance is converted into a modal

What is fixed:

- the right island is correct for guest/share mode
- signed-in shell controls are removed from the visible top chrome
- profile interactions are blocked by modal

What remains lighter-touch:

- non-profile shell navigation still routes normally
- protected destinations still auth-gate through existing app routing rather than every shell control opening the profile auth modal

This is acceptable for the current brief because the critical product requirement was the real profile page plus interaction gating, not a full public-shell redesign.

---

## Deferred

### 1. Board share behavior remains on the existing public landing flow

No board-share architecture changes were made in this pass.

Reason:

- `parking3.md` scoped the correction to profile shares, content share counting, and auth flow

### 2. Share-open attribution on `/s/...` was not removed

Existing share-open attribution remains in place.

Reason:

- the brief explicitly said not to remove it unless clearly wrong
- this pass adds outbound-action attribution on top of it

---

## Audit Mismatch / Notable Decisions

### 1. The guest-profile route uses additive public profile endpoints instead of weakening authenticated ones

Decision:

- existing `/rora/main/profile/resolve/:username` and `/rora/main/profile/:userId` remain auth-protected
- additive public endpoints were introduced for guest/share mode

Reason:

- preserves existing request/response contracts for authenticated profile surfaces
- avoids broad auth-surface regression risk
- still allows the real frontend profile page to render for guests

### 2. The fake public profile page still exists in source but is bypassed

Decision:

- the old `PublicProfileShareView` path in `ShareLandingPage.jsx` is no longer used
- it was not fully deleted in this pass

Reason:

- keeps the correction diff smaller and easier to review
- architectural behavior is corrected without forcing a larger delete/refactor in the same pass

---

## Files Changed

### Frontend

- `rora-frontend/src/main.jsx`
- `rora-frontend/src/pages/ProfileRouteEntry.jsx`
- `rora-frontend/src/pages/ShareLandingPage.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/sections/ProfileSection.jsx`
- `rora-frontend/src/main/components/ShareSheetModal.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/src/pages/Login.jsx`
- `rora-frontend/src/pages/Register.jsx`
- `rora-frontend/src/pages/RegisterComplete.jsx`
- `rora-frontend/src/pages/Components/form.jsx`

### Backend

- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/services/feedInteractionService.js`
- `backend-logic/roraArch/services/identityService.js`
- `backend-logic/roraArch/services/authOnboardingService.js`
- `backend-logic/roraArch/schemas/externalShareSchema.js`

---

## Verification

Executed:

- `node --check backend-logic/roraArch/mainController.js`
- `node --check backend-logic/roraArch/services/feedInteractionService.js`
- `node --check backend-logic/roraArch/services/identityService.js`
- `node --check backend-logic/roraArch/services/authOnboardingService.js`
- `npm run build` in `rora-frontend`

Results:

- all touched backend files passed syntax validation
- frontend production build passed successfully
- existing Vite chunk-size warning remains, but no new build errors were introduced

---

## Outcome Summary

### Fixed

- shared profile links now use the real profile page instead of a fake duplicate page
- the real profile page now supports guest/share mode with auth-gated interaction
- top-right profile chrome now shows `Sign Up` / `Log In` for guest share mode
- external share actions now increment real share counts for posts and verse posts
- login/session persistence was fixed at the backend session-write layer

### Partially Fixed

- guest-share shell behavior is aligned where it mattered for the brief, but shell-wide modal gating was intentionally not broadened beyond the relevant profile interactions

### Deferred

- board share flow remains unchanged
- share-open attribution remains in place alongside the new outbound-action attribution
