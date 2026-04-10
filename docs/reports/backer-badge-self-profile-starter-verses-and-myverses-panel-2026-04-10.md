# Backer Badge, Starter Verses, and My Verses Panel Report

Date: April 10, 2026

## Scope

This pass covered three user-facing issues:

1. Backer badges still not appearing on the main profile header.
2. The right stats rail in `My Verses` not visually matching the blurred glass treatment used elsewhere.
3. New accounts needing automatic starter-pack membership in the predefined platform verses.

## Fixed

### 1. Self-profile backer badge fallback

Files:

- [ProfileSection.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/sections/ProfileSection.jsx)

What changed:

- The main profile header now computes `profileHeaderBadgeState`.
- For self-profile views, that badge state merges `profile.core` with the authenticated session user from `useAuth()`.
- This makes the badge renderer resilient when the profile payload is stale but the session already knows the user is a backer.

Why this matters:

- The shared badge component already correctly appends the badge to the username when `isBacker` is true.
- The live profile API currently omits badge fields for public profile payloads, so the main profile needed a safe session-backed fallback for the current logged-in user.

### 2. Starter-pack verse auto-join for new accounts

Files:

- [starterVerseService.js](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/services/starterVerseService.js)
- [authOnboardingService.js](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/services/authOnboardingService.js)
- [identityService.js](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/services/identityService.js)

What changed:

- Added `listActiveStarterVerses()` to read predefined active verses from the live `verses` table.
- Added `ensureStarterVerseMemberships(user)` to provision memberships and subaccounts through the existing `identityModel.subAccCreation(...)` path.
- Called that helper from:
  - email/password signup completion
  - OAuth profile completion
  - legacy dev register flow

Current starter-pack source of truth:

- All `verses` rows with `is_predefined = true` and `status = 'active'`

Live production query on April 10, 2026 returned:

- `aesthetics`
- `tech`
- `anime`
- `car`

This means new accounts will now be auto-joined into the current predefined platform starter pack instead of only seeing those verses incidentally through hub browse/discovery state.

### 3. My Verses right rail blur hardening

Files:

- [main.css](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css)

What changed:

- Hardened `.main-myverses-showcaseRail` with its own glass shell:
  - border
  - radius
  - translucent background
  - backdrop blur
  - overflow clipping
  - isolation
- Updated `.main-myverses-showcaseInfoCard` to inherit the rail radius and use a stronger layered glass fill.

Result:

- The right stats panel in `My Verses` now matches the rest of the Verse Hub glass treatment much more closely.

## Partially Fixed

### Public-profile badge rendering on the currently running backend

Files already patched in repo:

- [profilePrivacy.js](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/contracts/profilePrivacy.js)
- [mainController.js](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/mainController.js)

Status:

- The repo code is wired to expose backer fields from aggregated profile payloads.
- The currently running live API behind `https://api.rorasocial.com` is still returning profile payloads without those backer fields.

Live trace on April 10, 2026:

- Database contains at least one real backer row:
  - `id = 205`
  - `username = "userrname"`
  - `is_backer = true`
  - `backer_badge_tier = "kickstarter_gradient"`
- Live request:
  - `GET https://api.rorasocial.com/rora/main/profile/public/205`
- Live response still omitted:
  - `isBacker`
  - `backerBadgeTier`
  - `showBackerBadge`
  - `shouldShowBackerBadge`

Implication:

- Self-profile badge rendering is now resilient in the frontend.
- Public-profile badge rendering for other users still depends on the running backend being updated to the patched contract/controller code.

## Audit Mismatch

### Backer-key signup path is implemented, but the current backend env is not configured for it

Trace:

- `validateKickstarterBackerKey(...)` is wired into:
  - signup completion
  - OAuth complete-profile
  - legacy register
- The current backend environment on this machine has:
  - `DATABASE_URL`: present
  - `SUPABASE_URL`: present
  - `SUPABASE_SERVICE_ROLE_KEY`: present
  - `KICKSTARTER_BACKER_KEY`: missing

Implication:

- Existing backers stored in the DB can be displayed by the app once the right payload reaches the frontend.
- New signup claims using a backer key will still fail with `backer_key_unavailable` until `KICKSTARTER_BACKER_KEY` is configured in the running backend environment.

## Deferred

### Hub preview semantics

I confirmed separately that Verse Hub’s hero/discovery preview still mixes:

- joined verses
- directory verses
- recommendation verses

That is not what caused the removed shelf distortion, and it is less confusing now that starter-pack auto-join is in place, so I did not change that behavior in this pass.

## Verification

### Backend syntax

Passed:

- `node --check backend-logic/roraArch/services/authOnboardingService.js`
- `node --check backend-logic/roraArch/services/identityService.js`
- `node --check backend-logic/roraArch/services/starterVerseService.js`
- `node --check backend-logic/tests/confidence.mjs`

### Confidence suite

Command:

- `node backend-logic/tests/confidence.mjs`

Result:

- Backer-badge confidence check passed with the new self-profile and starter-pack assertions.
- One unrelated pre-existing failure remains:
  - missing migration inventory file `20260316000016_rora_rls.sql`

### Frontend build

Passed:

- `npm run build` in `rora-frontend`

Note:

- Existing large-chunk Vite warning remains, but the build completed successfully.

### Live data checks

Passed:

- Verified 4 active predefined starter verses in production data:
  - aesthetics
  - tech
  - anime
  - car
- Verified live DB still has a backer user row.
- Verified the current live public profile endpoint still omits backer badge fields for that backer.
