# Backer Claim Code Transition — Technical Report

Date: 2026-04-11

## Summary

This report documents the transition of the Rora backer badge grant system from a shared `KICKSTARTER_BACKER_KEY` environment variable to a unique one-time claim code system. The existing entitlement/display architecture was preserved intact.

## What Changed

The **claim mechanism** was replaced. The **entitlement model**, **visibility model**, **API contracts**, and **badge visuals** remain unchanged.

### Before

- A single shared key (`KICKSTARTER_BACKER_KEY`) was validated at signup
- All backers used the same key
- Existing users could only be granted badges via an internal script

### After

- Each backer gets a unique code (format: `RORA-XXXX-XXXX-XXXX`)
- Codes are stored as SHA-256 hashes — raw codes are never persisted
- Codes can be redeemed during signup (same `backerKey` field) or by existing logged-in users via Settings
- A reservation/finalization pattern ensures atomicity during signup
- Rollout mode (`BACKER_CLAIM_MODE`) allows `codes_only`, `hybrid`, or `shared_key` for safe transition

## Files Changed

### New Files

| File | Purpose |
|------|---------|
| `backend-logic/migrations/050_backer_claim_codes.sql` | Migration: `backer_claim_codes` table, indexes, constraints, RLS, trigger |
| `supabase/migrations/20260411000054_backer_claim_codes.sql` | Supabase migration mirror |
| `backend-logic/roraArch/contracts/backerClaimCode.js` | Core claim code contract: normalize, hash, validate, reserve, finalize, redeem |
| `backend-logic/roraArch/schemas/backerRedeemSchema.js` | Zod schema for existing-user redeem route |
| `backend-logic/scripts/generateBackerCodes.js` | Batch code generation script for ops/fulfillment |
| `backend-logic/scripts/manageBackerCodes.js` | Code inspection, revocation, stats, reservation cleanup |

### Modified Files

| File | Change |
|------|--------|
| `backend-logic/roraArch/services/authOnboardingService.js` | Replaced `validateKickstarterBackerKey` with `reserveBackerClaim`/`finalizeReservation`/`releaseReservation` in both `signupCompleteProfile` and `oauthCompleteProfile` |
| `backend-logic/roraArch/services/identityService.js` | Replaced `validateKickstarterBackerKey` with `validateBackerClaim` in legacy `register()`, added `finalizeDirectRedeem` call |
| `backend-logic/roraArch/mainController.js` | Added `POST /rora/main/cockpit/backer-badge/redeem` route with rate limiting and session update |
| `rora-frontend/src/main/settings/SettingsPage.jsx` | Added "Backer Badge" section with code input + claim button for non-backers, status display for backers |

### Untouched Files (Preserved)

| File | Why |
|------|-----|
| `backend-logic/roraArch/contracts/backerBadge.js` | Entitlement normalization and display derivation unchanged |
| `backend-logic/roraArch/contracts/sessionUser.js` | Session contract unchanged |
| `backend-logic/roraArch/contracts/profilePrivacy.js` | Profile payload unchanged |
| `backend-logic/roraArch/contracts/subaccountCockpit.js` | Cockpit payload unchanged |
| `backend-logic/roraArch/models/authOnboardingModel.js` | `insertUser`, `grantBackerBadge` unchanged |
| `backend-logic/scripts/grantBackerBadge.js` | Manual grant script preserved |
| `rora-frontend/src/components/BackerBadge.jsx` | Badge visuals untouched |
| `rora-frontend/src/components/BackerBadge.css` | Badge CSS untouched |

## Database Schema

### `backer_claim_codes` Table

| Column | Type | Purpose |
|--------|------|---------|
| `id` | bigserial PK | Row identifier |
| `code_hash` | text UNIQUE NOT NULL | SHA-256 of normalized code |
| `code_prefix` | text | First 4 chars (display hint) |
| `code_last4` | text | Last 4 chars (display hint) |
| `badge_tier` | text | Defaults to `kickstarter_gradient` |
| `grant_source` | text | Defaults to `kickstarter_code_v1` |
| `status` | text | `active` / `reserved` / `redeemed` / `revoked` / `expired` |
| `claimed_by_user_id` | bigint | User who redeemed |
| `claimed_at` | timestamptz | When redeemed |
| `reserved_for_signup_token` | text | Pending signup token (reservation) |
| `reserved_at` / `reservation_expires_at` | timestamptz | Reservation window (15 min TTL) |
| `issued_to_email` | text | Optional fulfillment tracking |
| `issued_to_kickstarter_backer_id` | text | Optional fulfillment tracking |
| `metadata` | jsonb | Extensible metadata |
| `revoked_at` / `revoke_reason` | text | Revocation tracking |
| `created_at` / `updated_at` | timestamptz | Timestamps (auto-updated trigger) |

Indexes on: `status`, `claimed_by_user_id`, `reserved_for_signup_token`, `reservation_expires_at`.

## Signup Flow (Reservation/Finalization Pattern)

### Email/Password and OAuth Signup

1. User fills `backerKey` field during signup (optional, unchanged field name)
2. `reserveBackerClaim(backerKey, signupToken)` is called:
   - Normalizes code (uppercase, strip spaces/hyphens)
   - Hashes and looks up in `backer_claim_codes`
   - If valid and available: atomically marks as `reserved` with signup token and 15-minute TTL
   - Returns `grantValues` for atomic user creation
3. User is created with `backerBadgeGrant` (existing atomic insert path preserved)
4. On success: `finalizeReservation(signupToken, userId)` marks code as `redeemed`
5. On failure: `releaseReservation(signupToken)` resets code to `active`

This preserves the atomic badge persistence on account creation.

## Existing-User Redeem Flow

1. Logged-in user enters code in Settings > Backer Badge
2. `POST /rora/main/cockpit/backer-badge/redeem` with `{ backerCode }`
3. `redeemClaimCode(rawCode, userId)`:
   - Checks if user already has `is_backer = true` → rejects with `already_backer`
   - Validates code (same lookup as signup)
   - Atomically marks code `redeemed` and grants entitlement on `rora` table
   - On grant failure: rolls back code status
4. Session is updated with `isBacker: true` and `backerBadgeTier`

## Rollout Mode

Controlled by `BACKER_CLAIM_MODE` environment variable:

| Mode | Behavior |
|------|----------|
| `codes_only` (default) | Only unique claim codes accepted |
| `hybrid` | Try claim code first, fall back to legacy shared key |
| `shared_key` | Legacy behavior only |

The `hybrid` mode enables safe rollout. Once all backers have unique codes, switch to `codes_only` and retire the shared key.

## Error Codes

| Code | Meaning |
|------|---------|
| `invalid_claim_code` | Code not found in DB |
| `claim_code_already_redeemed` | Code already used |
| `claim_code_revoked` | Code has been revoked |
| `claim_code_expired` | Code has expired |
| `claim_code_unavailable` | DB lookup failed |
| `already_backer` | User already has entitlement |
| `reservation_invalid` | Reservation lookup failed |
| `reservation_expired` | Reservation TTL exceeded |

## Ops Tooling

### Code Generation

```bash
# Generate 50 codes, export to CSV
node backend-logic/scripts/generateBackerCodes.js --count=50 --format=csv --output=codes.csv

# Generate 100 codes with custom tier
node backend-logic/scripts/generateBackerCodes.js --count=100 --tier=kickstarter_gradient

# Preview without DB insert
node backend-logic/scripts/generateBackerCodes.js --count=10 --dry-run
```

Code format: `RORA-XXXX-XXXX-XXXX` (unambiguous alphanumeric charset).

### Code Management

```bash
# Inspect a code
node backend-logic/scripts/manageBackerCodes.js --action=inspect --code=RORA-ABCD-EFGH-JKLM

# Inspect by DB ID
node backend-logic/scripts/manageBackerCodes.js --action=inspect --id=42

# Revoke a code
node backend-logic/scripts/manageBackerCodes.js --action=revoke --id=42 --reason="Duplicate issued"

# View status breakdown
node backend-logic/scripts/manageBackerCodes.js --action=stats

# Clean up expired reservations
node backend-logic/scripts/manageBackerCodes.js --action=cleanup-reservations
```

### Existing Manual Grant

`grantBackerBadge.js` is preserved and still works as an independent operator override.

## Invariants Preserved

### Entitlement Model

- `rora.is_backer` remains the canonical ownership check
- `rora.backer_badge_tier`, `backer_badge_granted_at`, `backer_badge_source` unchanged
- New code-based claims use source `kickstarter_code_v1` (distinct from legacy `kickstarter_key_v1`)
- Existing `kickstarter_key_v1` grants are untouched

### Visibility Model

- `verse_sub_accounts.show_backer_badge` unchanged
- Per-subaccount toggle unaffected
- Main account remains permanently badged

### API Contracts

- Session payload: `isBacker`, `backerBadgeTier` (unchanged)
- Main profile payload: all backer fields (unchanged)
- Cockpit payload: all backer fields per subaccount (unchanged)
- Verse payloads: badge display state (unchanged)
- Visibility toggle route: unchanged

### Frontend

- `backerKey` field in signup flows: unchanged (now validates against claim codes)
- `BackerBadge.jsx` and `BackerBadge.css`: visually untouched
- `UsernameWithBadge`: unchanged rendering primitive
- `resolveBackerBadgeState()`: unchanged normalizer

### Security

- Raw codes never stored in database
- Code hashes use SHA-256
- Rate limiting on redeem route (10 requests per 15 min)
- Reservation TTL prevents indefinite code locking
- Non-backers cannot access visibility toggle (existing gate preserved)

## Verification Results

| Check | Result |
|-------|--------|
| `node --check` on all 6 new/modified backend files | Pass |
| Backend confidence tests (`confidence.mjs`) | 8 passed, 1 failed (pre-existing RLS inventory issue, unrelated) |
| Frontend build (`vite build`) | Pass (1973 modules, no errors) |

The single pre-existing failure is the RLS migration inventory check (`Missing Supabase migration 20260316000016_rora_rls.sql`), which predates this feature and is not caused by any changes here.

## Known Couplings

1. **Signup storage coupling preserved**: `createUserAndSetSession` still uses direct insert for atomic badge persistence when `backerBadgeGrant.is_backer === true`. The reservation pattern wraps this without changing the inner mechanics.

2. **Rollout mode coupling**: The `BACKER_CLAIM_MODE` env var affects all three claim paths (email signup, OAuth signup, legacy register). Change it in one place to transition all paths simultaneously.

3. **Session update on redeem**: The redeem route updates `req.session.user` inline. If session structure changes in the future, this must be kept in sync with `buildSessionUser()`.
