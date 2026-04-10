# Backer Badge Verse Settings Verification

Date: 2026-04-10

## Scope

- verify the backer badge render path before push
- confirm the backer-key env is present locally
- add a Verse Settings control to hide/show the badge per joined verse subaccount
- document what is fixed in code versus what still depends on deployment/runtime state

## Fixed

### Verse Settings now includes a per-subaccount backer badge control

Implemented in:

- `rora-frontend/src/main/verseSettings/VerseSettingsPage.jsx`
- `rora-frontend/src/main/verseSettings/components/VerseJoinedManager.jsx`
- `rora-frontend/src/main/main.css`

Behavior:

- Verse Settings now loads the joined verse subaccount roster from `/rora/main/cockpit`
- if the account has backer entitlement, the Joined Manager section shows:
  - a dropdown of joined verse subaccounts
  - a live preview of the selected verse username with the badge appended
  - the existing per-subaccount show/hide toggle
- the control only affects verse subaccounts
- the main Rora account remains permanent-on

### Confidence coverage now matches the current backer UX

Updated:

- `backend-logic/tests/confidence.mjs`

The confidence suite now verifies:

- the renamed `Backer key` field and placeholder
- main profile badge selection columns
- shared username-with-badge usage on main and verse surfaces
- the new Verse Settings backer badge manager

## Verified

### Backer key env is present locally

Local non-sensitive validator probe result:

```json
{"ok":true,"provided":true,"hasGrant":true,"tier":"kickstarter_gradient"}
```

This confirms:

- `backend-logic/.env` now includes `KICKSTARTER_BACKER_KEY`
- the configured key validates successfully
- successful claims grant `kickstarter_gradient`

### Main profile aggregation contract produces a visible badge state

Local probe against `buildAggregatedProfile(...)` with a backer user row returned:

```json
{
  "isBacker": true,
  "tier": "kickstarter_gradient",
  "shouldShow": true,
  "showBackerBadge": true
}
```

This confirms the main-profile aggregation contract will expose a visible badge when the backend code is running.

### Real DB entitlement check

Live database check showed:

- `iamnaym0ri` is not marked as a backer
- `mr.jj` is not marked as a backer
- `userrname` is marked as a backer with `kickstarter_gradient`

Important consequence:

- the two accounts previously used for UI comparison would never show the badge because they do not have backer entitlement

### Build and confidence verification

Passed:

- `node --check backend-logic/tests/confidence.mjs`
- `npm run build` in `rora-frontend`

Confidence suite result:

- backer badge checks passed
- only pre-existing failure remains: missing migration inventory file `20260316000016_rora_rls.sql`

## Partial / Runtime Mismatch

### Production public profile API still does not expose the badge today

As of 2026-04-10, this live response still omits backer badge fields:

- `https://api.rorasocial.com/rora/main/profile/public/205`

Observed behavior:

- the response includes `core.username`
- it does not include `core.isBacker`, `core.backerBadgeTier`, or `core.shouldShowBackerBadge`

Meaning:

- the repo code is patched correctly
- the currently running production backend is still serving the old public-profile contract, or has not been restarted/redeployed with the updated backend files

This is the main reason a real backer badge can still appear missing live even though the local code path is correct.

## Deferred / Blocked

### Visual snapshot capture

I attempted headless browser verification, but Playwright Chromium still cannot launch in this environment because the host is missing:

- `libnspr4.so`

So I could not attach a real screenshot from the running app in this container.

## Recommendation Before Push

1. Push both the frontend and backend changes together.
2. Redeploy or restart the backend that serves `api.rorasocial.com`.
3. Re-login with a real backer account after deploy so the refreshed session includes backer entitlement.
4. Verify the main profile against a user that actually has `is_backer = true`.

