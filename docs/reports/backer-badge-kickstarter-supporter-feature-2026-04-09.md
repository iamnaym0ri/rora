# Backer Badge Kickstarter Supporter Feature

Date: 2026-04-09

## Fixed

- Established a live production Supabase Postgres connection from `backend-logic/.env` and confirmed DDL access before implementation.
- Applied the production schema update directly against the live database for the required account-level and subaccount-level backer fields.
- Added backend backer-key validation using `KICKSTARTER_BACKER_KEY` without storing the submitted raw key.
- Added permanent account-level entitlement fields to auth/session payloads so the frontend can reliably know whether the signed-in user is a backer.
- Added per-subaccount display control via `/rora/main/cockpit/backer-badge`, backed by `verse_sub_accounts.show_backer_badge`.
- Extended owned-profile and public-profile payloads to expose `isBacker`, `backerBadgeTier`, `showBackerBadge`, and `shouldShowBackerBadge`.
- Added shared reusable frontend badge UI via `BackerBadge` and `UsernameWithBadge`.
- Added optional signup `Backer?` input support to both password signup and OAuth profile-completion signup.
- Added profile/settings rendering so the badge appears beside subaccount usernames and can be toggled per subaccount where the user has entitlement.
- Added a minimal internal existing-user grant path via `backend-logic/scripts/grantBackerBadge.js`.

### Live SQL Applied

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

### Production Schema Verification

- `public.rora.is_backer`: `boolean`, `NOT NULL`, default `false`
- `public.rora.backer_badge_tier`: `text`, nullable
- `public.rora.backer_badge_granted_at`: `timestamptz`, nullable
- `public.rora.backer_badge_source`: `text`, nullable
- `public.verse_sub_accounts.show_backer_badge`: `boolean`, `NOT NULL`, default `true`

### Key Files Changed

- `backend-logic/roraArch/contracts/backerBadge.js`
  Added entitlement normalization, display-state derivation, secure key validation, and canonical grant values.
- `backend-logic/roraArch/services/authOnboardingService.js`
  Added optional backer-key handling to email/password and OAuth completion flows.
- `backend-logic/roraArch/services/identityService.js`
  Added legacy dev register-path support for optional backer claims.
- `backend-logic/roraArch/contracts/sessionUser.js`
  Exposed `isBacker` and `backerBadgeTier` on the session contract.
- `backend-logic/roraArch/contracts/subaccountCockpit.js`
  Added entitlement-aware cockpit payload decoration and per-subaccount badge visibility updates.
- `backend-logic/roraArch/mainController.js`
  Added `/cockpit/backer-badge`.
- `backend-logic/roraArch/services/subaccountContentService.js`
  Added badge exposure for owned subaccount profile payloads.
- `backend-logic/verseArch/verseService.js`
  Added badge exposure for public verse profile payloads.
- `backend-logic/scripts/grantBackerBadge.js`
  Added minimal internal grant tooling for already-existing supporters.
- `rora-frontend/src/components/BackerBadge.jsx`
  Added shared SVG badge and username+badge renderer.
- `rora-frontend/src/pages/Register.jsx`
  Added optional `Backer?` field and inline validation handling.
- `rora-frontend/src/pages/RegisterComplete.jsx`
  Added optional `Backer?` field and inline validation handling for OAuth signup completion.
- `rora-frontend/src/main/sections/OverviewSection.jsx`
  Added per-subaccount `Show Backer Badge` toggle and backer-aware username rendering.
- `rora-frontend/src/main/components/renderers/RendererFamilies.jsx`
  Added badge-aware cockpit slot username rendering.
- `rora-frontend/src/blocks/features/grunge/AestheticProfile.jsx`
- `rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticProfileSharedView.jsx`
- `rora-frontend/src/blocks/features/overlays/userDisplayOverlayBlock.jsx`
  Extended aesthetic profile surfaces so badge rendering follows subaccount usernames consistently.

### Manual Grant Usage

```bash
cd backend-logic
npm run grant:backer-badge -- --identifier=<user-id-or-email-or-username> --dry-run
npm run grant:backer-badge -- --identifier=<user-id-or-email-or-username>
```

The script preserves existing grant timestamps/source if a user is already marked as a backer and only normalizes missing entitlement fields.

## Partially Fixed

- None.

## Deferred

- None. The requested minimal existing-user grant support shipped as an internal script rather than an admin route or dashboard to keep the privilege surface area small.

## Audit Mismatch

- `backend-logic/tests/confidence.mjs` still fails an existing unrelated repository inventory assertion:
  `Missing Supabase migration 20260316000016_rora_rls.sql`
- This mismatch predates the backer badge work and is not caused by the new feature. I left it unchanged because this task explicitly asked to keep the work tightly scoped.

## Verification

- Verified live production DB connectivity from `backend-logic/.env` and successfully executed a rollback-only DDL probe before the schema change.
- Re-queried `information_schema.columns` after the live SQL update and confirmed the new column types, nullability, and defaults.
- Ran `backend-logic` syntax verification:
  `npm run check:syntax`
  Result: passed.
- Ran targeted backend confidence checks:
  `npm test`
  Result: new backer-badge check passed; overall suite still has the unrelated pre-existing migration inventory failure noted above.
- Ran frontend production build:
  `npm run build`
  Result: passed.

## Notes

- The raw submitted backer key is never inserted into `rora`, `verse_sub_accounts`, `pending_signups`, or any other table.
- New subaccounts now inherit display-on by default through the live `show_backer_badge default true` schema change.
- Users without account-level entitlement do not get a meaningful badge toggle path because the backend route rejects the update and the frontend only renders the toggle for entitled users.
