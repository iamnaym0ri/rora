# Backer Badge Hard Cap Enforcement

Date: 2026-04-19

## Summary

Implemented a permanent hard cap of `1000` for:

- total lifetime backer claim codes ever issued
- total accounts that can hold the canonical backer entitlement (`rora.is_backer = true`)

This closes the earlier gap where the admin portal allowed `2000`, the fulfillment script allowed `10000`, and there was no database-level enforcement to prevent concurrent or alternate grant paths from exceeding the intended ceiling.

## Fixed

1. Shared backend cap contract

- Added [backerBadgeCap.js](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/contracts/backerBadgeCap.js) as the single source of truth for:
  - `BACKER_BADGE_HARD_CAP = 1000`
  - current issued-code count
  - current granted-badge count
  - friendly `409` cap errors for both code issuance and badge grants

2. Code generation paths now honor the hard cap

- [adminOpsService.js](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/services/adminOpsService.js) now:
  - validates generation requests against `1..1000`
  - blocks generation when the remaining lifetime code capacity is smaller than the requested batch
  - exposes lifetime-cap snapshot fields in the backer-code stats payload
- [generateBackerCodes.js](/home/iamnaym0ri/projects/rora/backend-logic/scripts/generateBackerCodes.js) now:
  - validates against `1..1000`
  - pre-checks remaining lifetime code capacity
  - inserts in a single DB call instead of chunking, so a batch either lands or fails as one unit

3. Badge grant paths now honor the hard cap

- [authOnboardingModel.js](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/models/authOnboardingModel.js) now enforces the hard cap before:
  - direct user inserts that include `backerBadgeGrant`
  - any later `grantBackerBadge()` mutation
- [backerClaimCode.js](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/contracts/backerClaimCode.js) now routes code-based redemption and shared-key redemption through the same capped grant model path and returns a dedicated `backer_badge_cap_reached` result when the cap has been hit.
- Signup/register flows in [identityService.js](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/services/identityService.js) and [authOnboardingService.js](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/services/authOnboardingService.js) now surface that cap as a user-facing `409` instead of collapsing into a generic `500`.
- Existing-user redemption in [mainController.js](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/mainController.js) now returns `409` for the cap-reached case.

4. Database-level enforcement

- Added [054_backer_badge_hard_cap.sql](/home/iamnaym0ri/projects/rora/backend-logic/migrations/054_backer_badge_hard_cap.sql) and its Supabase mirror [20260419000100_backer_badge_hard_cap.sql](/home/iamnaym0ri/projects/rora/supabase/migrations/20260419000100_backer_badge_hard_cap.sql).
- The migration adds two trigger-based invariants:
  - `backer_claim_codes` can never exceed `1000` total lifetime rows
  - `rora.is_backer = true` can never exceed `1000` total rows
- Each trigger takes a transaction-scoped advisory lock so concurrent inserts/grants are serialized and cannot race past the cap.
- Applied the SQL live against production via the backend `DATABASE_URL`, then verified both triggers exist:
  - `trg_backer_code_hard_cap`
  - `trg_backer_badge_hard_cap`

5. Admin portal copy / UI limits

- [BackerCodesScreen.jsx](/home/iamnaym0ri/projects/rora/rora-admin-portal/src/screens/BackerCodesScreen.jsx) now:
  - shows `Count (1–1000)`
  - sets the input `max` to `1000`
  - calls out the permanent lifetime hard cap in the screen note
  - shows lifetime-cap tracking values in the inventory panel

## Deferred / Notes

- The legacy dev-only `register()` path still creates the non-backer account row first and then applies the badge grant afterward. In production this route is disabled, so the user-facing hard-cap risk is on the real signup / OAuth / redemption / admin flows, all of which are now covered.
- I added durable migration files because this is a high-impact platform invariant that should stay documented in-repo even though the SQL was also applied live.

## Verification

- `backend-logic`: `node --check roraArch/contracts/backerBadgeCap.js`
- `backend-logic`: `node --check roraArch/contracts/backerClaimCode.js`
- `backend-logic`: `node --check roraArch/models/authOnboardingModel.js`
- `backend-logic`: `node --check roraArch/services/adminOpsService.js`
- `backend-logic`: `node --check scripts/generateBackerCodes.js`
- `backend-logic`: `node --check roraArch/services/identityService.js`
- `backend-logic`: `node --check roraArch/services/authOnboardingService.js`
- `backend-logic`: `node --check roraArch/mainController.js`
- `backend-logic`: `npm run check:syntax`
- `rora-admin-portal`: `npm run build`
- Live DB: applied [054_backer_badge_hard_cap.sql](/home/iamnaym0ri/projects/rora/backend-logic/migrations/054_backer_badge_hard_cap.sql) through `DATABASE_URL`
- Live DB: verified trigger presence for `trg_backer_code_hard_cap` and `trg_backer_badge_hard_cap`
- Live DB snapshot after apply: `issued_total = 4`, `granted_total = 1`

## Result

Backer code issuance is now capped at `1000` for the lifetime of the system, and backer badge entitlement grants are also capped at `1000` accounts. The app-level checks produce friendly operator/user errors, and the DB-level triggers prevent bypasses or concurrency races from pushing Rora over the hard cap.
