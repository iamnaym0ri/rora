# Backer Badge Feature Report

Date: 2026-04-09

## Scope

Implemented a permanent Kickstarter backer badge system for Rora with:

- live production schema updates
- signup-time backer key claiming
- account/session payload exposure
- per-subaccount badge visibility control
- shared badge UI rendering
- manual grant support for existing users

## Live Database Work

Live connection was established against the production Supabase Postgres database using `backend-logic/.env`.

Connection and migration capability were verified by:

- connecting successfully as the database user
- performing a rolled-back DDL probe before schema changes
- executing the backer badge schema SQL directly against production
- verifying the resulting columns from `information_schema.columns`

### SQL Applied Live

```sql
BEGIN;
ALTER TABLE public.rora ADD COLUMN IF NOT EXISTS is_backer boolean;
UPDATE public.rora SET is_backer = false WHERE is_backer IS NULL;
ALTER TABLE public.rora ALTER COLUMN is_backer SET DEFAULT false;
ALTER TABLE public.rora ALTER COLUMN is_backer SET NOT NULL;
ALTER TABLE public.rora ADD COLUMN IF NOT EXISTS backer_badge_tier text;
ALTER TABLE public.rora ADD COLUMN IF NOT EXISTS backer_badge_granted_at timestamptz;
ALTER TABLE public.rora ADD COLUMN IF NOT EXISTS backer_badge_source text;

ALTER TABLE public.verse_sub_accounts ADD COLUMN IF NOT EXISTS show_backer_badge boolean;
UPDATE public.verse_sub_accounts SET show_backer_badge = true WHERE show_backer_badge IS NULL;
ALTER TABLE public.verse_sub_accounts ALTER COLUMN show_backer_badge SET DEFAULT true;
ALTER TABLE public.verse_sub_accounts ALTER COLUMN show_backer_badge SET NOT NULL;
COMMIT;
```

### Live Schema Verification

Verified after execution:

- `rora.is_backer` exists, `boolean`, `NOT NULL`, default `false`
- `rora.backer_badge_tier` exists, `text`
- `rora.backer_badge_granted_at` exists, `timestamptz`
- `rora.backer_badge_source` exists, `text`
- `verse_sub_accounts.show_backer_badge` exists, `boolean`, `NOT NULL`, default `true`

## Fixed

### Backend entitlement + signup flow

- Added `backend-logic/roraArch/contracts/backerBadge.js` for:
  - entitlement normalization
  - render-safe derived badge state
  - secure backer key validation with timing-safe comparison
  - canonical grant values
- Extended both final signup flows to accept optional `backerKey`:
  - email/password completion
  - OAuth completion
- Extended the legacy register path to support the same optional backer key behavior
- Valid backer keys now grant:
  - `is_backer = true`
  - `backer_badge_tier = 'kickstarter_gradient'`
  - `backer_badge_granted_at = now()`
  - `backer_badge_source = 'kickstarter_key_v1'`
- Invalid keys now block signup completion with a clear validation response
- Blank/missing keys still allow normal signup
- Raw submitted backer keys are never stored in the database

### Backend payloads + subaccount toggle

- Session/auth payloads now expose:
  - `isBacker`
  - `backerBadgeTier`
- Subaccount cockpit payloads now expose:
  - `isBacker`
  - `backerBadgeTier`
  - `showBackerBadge`
  - `shouldShowBackerBadge`
- Own-subaccount profile payload now exposes badge state
- Public verse profile payload now exposes badge state
- Added `POST /rora/main/cockpit/backer-badge` for per-subaccount badge visibility updates
- Only entitled backers can meaningfully toggle this setting

### Frontend UI

- Added reusable shared components:
  - `rora-frontend/src/components/BackerBadge.jsx`
  - `rora-frontend/src/components/BackerBadge.css`
- Added optional `Backer?` field with inline validation to:
  - `rora-frontend/src/pages/Register.jsx`
  - `rora-frontend/src/pages/RegisterComplete.jsx`
- Added `Show Backer Badge` per-subaccount toggle to the Overview cockpit/settings flow
- Updated subaccount username rendering to use the shared badge component in:
  - overview/cockpit surfaces
  - aesthetic profile surfaces
  - expanded profile surfaces
  - shared viewer/overlay profile surfaces

### Manual grant support

- Added internal script:
  - `backend-logic/scripts/grantBackerBadge.js`
- Added package command:
  - `npm run grant:backer-badge -- --identifier=<user-id|email|username>`
- Optional preview mode:
  - `npm run grant:backer-badge -- --identifier=<value> --dry-run`

## Partially Fixed

- None.

## Deferred

- None within the requested feature scope.

## Audit Mismatch

The existing backend confidence suite still reports one unrelated pre-existing repo mismatch:

- Missing Supabase migration file: `20260316000016_rora_rls.sql`

This is not caused by the backer badge feature and was not modified as part of this scoped implementation.

## Verification

### Passed

- Live production schema verification via `information_schema.columns`
- `node --check` on all changed backend files, including the new backer contract, schemas, services, controller route, and grant script
- `npm run build` in `rora-frontend`
- `npm test` backer-badge feature assertion block

### Existing Unrelated Failure

- `npm test` still exits non-zero because of the unrelated migration inventory mismatch noted above

### Concrete Command Outcomes

- `npm test` in `backend-logic`
  - `7 passed, 1 failed, 8 total`
  - failing item: missing `20260316000016_rora_rls.sql`
- `npm run build` in `rora-frontend`
  - passed
- targeted backend syntax checks
  - passed

## Files Changed

Backend:

- `backend-logic/roraArch/contracts/backerBadge.js`
- `backend-logic/roraArch/contracts/sessionUser.js`
- `backend-logic/roraArch/contracts/subaccountCockpit.js`
- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/models/authOnboardingModel.js`
- `backend-logic/roraArch/schemas/registerSchema.js`
- `backend-logic/roraArch/schemas/signupCompleteProfileSchema.js`
- `backend-logic/roraArch/schemas/cockpitBackerBadgeSchema.js`
- `backend-logic/roraArch/services/authOnboardingService.js`
- `backend-logic/roraArch/services/identityService.js`
- `backend-logic/roraArch/services/subaccountContentService.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/scripts/grantBackerBadge.js`
- `backend-logic/package.json`

Frontend:

- `rora-frontend/src/components/BackerBadge.jsx`
- `rora-frontend/src/components/BackerBadge.css`
- `rora-frontend/src/pages/Register.jsx`
- `rora-frontend/src/pages/RegisterComplete.jsx`
- `rora-frontend/src/main/sections/OverviewSection.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/src/main/components/renderers/RendererFamilies.jsx`
- `rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx`
- `rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticProfileSharedView.jsx`
- `rora-frontend/src/blocks/features/overlays/userDisplayOverlayBlock.jsx`
