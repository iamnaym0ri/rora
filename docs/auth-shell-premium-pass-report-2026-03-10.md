# Auth Shell Premium Pass Report (2026-03-10)

## Files Changed
- `rora-frontend/src/pages/auth/AuthShell.jsx` (new)
- `rora-frontend/src/main/utils/authProviders.js` (new)
- `rora-frontend/src/pages/Login.jsx`
- `rora-frontend/src/pages/Register.jsx`
- `rora-frontend/src/pages/RegisterComplete.jsx`
- `rora-frontend/src/main/settings/SettingsPage.jsx`
- `rora-frontend/src/App.css`

## Where Google UI Was Hidden
1. Login page
- OAuth buttons now rendered from provider flags; Google hidden by default.

2. Register wizard (Step 1)
- OAuth buttons now rendered from provider flags; Google hidden by default.

3. Register complete page
- Defensive handling for `via=google` when Google is disabled:
  - Shows: "This signup method is currently unavailable."
  - Provides route back to `/register`.

4. Settings -> Connected Accounts
- Google connect row is conditionally rendered only when Google flag is enabled.
- Description text also adapts when Google is hidden.

## Provider Flag
- Added frontend-only flags in `src/main/utils/authProviders.js`:
  - `VITE_AUTH_GOOGLE_ENABLED` (default disabled)
  - `VITE_AUTH_DISCORD_ENABLED` (default enabled)

## Premium Auth Shell Redesign
- Added shared `AuthShell` with layered structure:
  - `auth-shell`, `auth-bg`, `auth-overlay`, `auth-content`, `auth-brand`, `auth-card`
- Reused existing Rora logo asset (`assets/1.png`) above the card.
- Login/Register/RegisterComplete all use the same shell.

## Highlight Color Behavior Change
- Neutral (white) notices now use `is-neutral`.
- Amber/orange warning state is reserved for step-skip attempts in register wizard (`skipStepNotice`).

## Build Check
- `npm --prefix rora-frontend run -s build` passes.

## Follow-up TODOs (when Google is re-enabled)
1. Set `VITE_AUTH_GOOGLE_ENABLED=1`.
2. Verify Login/Register show Google button again.
3. Verify Settings shows Google connect row.
4. Remove/adjust `via=google unavailable` copy in RegisterComplete if product decides to expose Google onboarding again.
