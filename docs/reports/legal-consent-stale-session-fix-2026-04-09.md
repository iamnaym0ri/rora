# Legal Consent Stale Session Fix

Date: 2026-04-09

## Summary

This fix addresses a stale-session edge case where a browser could remain logged in after its `rora` account row had been deleted directly from the database. In that state, the frontend could still treat the session as authenticated and trigger the forced legal-consent modal even though the account no longer existed.

The solution hardens session validation at the backend auth boundary, explicitly re-validates legal consent requests against the live `rora` table, and teaches the frontend auth provider to clear ghost sessions instead of surfacing the consent gate for a deleted account.

No database migration was required for this fix.

## Fixed

- Added a shared session-account validator at `backend-logic/roraArch/contracts/sessionGuard.js`.
- Added `findUserById` to `backend-logic/roraArch/models/identityModel.js` so session validation checks the actual `rora.id` row directly.
- Updated `backend-logic/middlewares/requireAuth.js` to reject and clear sessions whose backing `rora` row no longer exists.
- Updated `backend-logic/middlewares/optionalAuth.js` so public routes do not attach deleted users as viewer context.
- Updated `backend-logic/roraArch/mainController.js` `/me` handler to verify the backing account before returning a logged-in user payload.
- Updated `backend-logic/roraArch/services/legalConsentService.js` so both consent-status and accept endpoints confirm that the account still exists before reading or writing legal acceptance state.
- Updated `rora-frontend/src/Auth.jsx` so 401/session-missing legal responses clear auth state instead of leaving the app stuck behind the legal gate.
- Restyled the legal consent modal in `rora-frontend/src/App.css` to use a black backdrop and a more Rora-themed pink-on-black treatment.

## Partially Fixed

- The stale-session problem is fixed at the main auth entry points used by this flow: `/me`, `requireAuth`, `optionalAuth`, and the legal consent endpoints.
- I did not add a separate user-facing “account deleted” explainer screen in this pass. The current behavior is to clear the stale session and let existing route guards send the user back through normal unauthenticated flow.

## Deferred

- No broader auth/session refactor was done beyond the stale-session guardrails needed for this issue.
- No global design-system extraction for the legal modal was done; styling remains local to the existing `App.css` legal gate block.

## Audit Mismatch

- None identified during this task.

## Verification

Backend syntax checks passed:

```bash
node --check backend-logic/roraArch/contracts/sessionGuard.js
node --check backend-logic/roraArch/models/identityModel.js
node --check backend-logic/middlewares/requireAuth.js
node --check backend-logic/middlewares/optionalAuth.js
node --check backend-logic/roraArch/services/legalConsentService.js
node --check backend-logic/roraArch/mainController.js
```

Frontend production build passed:

```bash
cd rora-frontend
npm run build
```

Notes:

- Vite completed successfully.
- The existing large-chunk build warning remains, but it is unrelated to this fix.
