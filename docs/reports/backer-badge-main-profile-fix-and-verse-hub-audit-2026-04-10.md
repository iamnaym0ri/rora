# Backer Badge Main Profile Fix and Verse Hub Audit

Date: 2026-04-10

## Scope

User request covered two separate items:

1. Fix the missing backer badge on the main profile.
2. Compare the Verse Hub UI between `iamnaym0ri` and `mr.jj` on the live stack and correct the recommendation-panel layout issue if it could be reproduced.

## Fixed

### Main profile backer badge

Root cause was split across backend and frontend:

- `buildAggregatedProfile()` did not expose main-account backer entitlement/display fields in `profile.core`.
- The main profile header in `ProfileSection.jsx` still rendered a raw `@username` string instead of the shared `UsernameWithBadge` component.
- The profile routes in `mainController.js` were only selecting `id, username, name` from `public.rora`, so the aggregation layer never received the backer columns.

Changes made:

- `backend-logic/roraArch/contracts/profilePrivacy.js`
  - imports `deriveBackerBadgeDisplayState`
  - adds `isBacker`
  - adds `backerBadgeTier`
  - adds `backerBadgeGrantedAt`
  - adds `backerBadgeSource`
  - adds `showBackerBadge`
  - adds `shouldShowBackerBadge`
  - these are now included in `result.core`
- `backend-logic/roraArch/mainController.js`
  - added `PROFILE_USER_SELECT`
  - updated public profile payload builder to select backer badge fields from `rora`
  - updated authenticated `/profile/resolve/:username` flow to select backer badge fields from `rora`
  - updated authenticated `/profile/:userId` flow to select backer badge fields from `rora`
- `rora-frontend/src/main/sections/ProfileSection.jsx`
  - imports `UsernameWithBadge`
  - replaces the plain username header with the shared badge-aware renderer
- `backend-logic/tests/confidence.mjs`
  - extended backer badge confidence coverage so the main profile header and profile aggregation path are checked too

Result:

- main profile payload now carries the badge state
- main profile header now renders the badge when `shouldShowBackerBadge` is true

## Investigated

### Live Verse Hub comparison

I compared the two requested live accounts against the running stack:

- `iamnaym0ri`
  - joined verses: 4
  - recommended verses: 0
  - recommendation buckets: all 0
- `mr.jj`
  - joined verses: 1
  - recommended verses: 3
  - recommendation keys: `anime`, `car`, `tech`
  - recommendation buckets:
    - `likelyNext`: 3
    - `friendRelevant`: 3
    - `trending`: 0

This confirms the state difference the user described:

- `iamnaym0ri` is the empty-recommendation baseline
- `mr.jj` is the non-empty recommendation state

### Why no Verse Hub code change was committed

I did not commit a Verse Hub CSS/layout change because I could not verify the actual visual regression on this machine.

What I tried:

- verified the live frontend host was reachable
- verified the live API and authenticated Verse Hub payloads for both accounts
- attempted Playwright Chromium automation
- attempted Playwright Firefox automation

Blocked by host-level browser runtime dependencies:

- Chromium failed earlier on missing native libraries
- Firefox bundle downloaded successfully, but launch still failed with a host dependency error asking for `sudo npx playwright install-deps` / `libasound2t64`
- this environment does not provide sudo access for installing those host packages

Because of that, I could not truthfully mark the Verse Hub UI issue fixed. I also did not want to make an unverified CSS change and claim it solved the problem.

## Verification

Ran:

- `node --check backend-logic/roraArch/mainController.js`
- `node --check backend-logic/roraArch/contracts/profilePrivacy.js`
- `node backend-logic/tests/confidence.mjs`
- `npm run build` in `rora-frontend`

Results:

- backend syntax checks passed
- frontend production build passed
- confidence suite passed the updated backer badge check
- confidence suite still has one unrelated pre-existing failure:
  - missing migration inventory file `20260316000016_rora_rls.sql`

## Deferred

### Verse Hub visual fix

Deferred pending a browser-capable environment.

Next best path:

1. install the missing Playwright host dependencies on the machine running the automation
2. re-run the two-account live UI compare
3. capture screenshots and layout metrics for:
   - `.main-verse-hub-grid`
   - `.main-verse-hero-column`
   - `.main-verse-recommendation-column`
   - `.main-rec-entry`
4. patch only after the visual regression is concretely reproduced

## Files changed

- `backend-logic/roraArch/contracts/profilePrivacy.js`
- `backend-logic/roraArch/mainController.js`
- `backend-logic/tests/confidence.mjs`
- `rora-frontend/src/main/sections/ProfileSection.jsx`

## Worktree note

There was already an unrelated existing modification in `rora-frontend/src/App.css` before this work. I left it untouched.
