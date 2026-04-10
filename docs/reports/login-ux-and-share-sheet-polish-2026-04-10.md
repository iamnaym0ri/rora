# Login UX and Share Sheet Polish Report

Date: April 10, 2026

## Scope

This pass covered:

1. Showing a missing-account error when a user tries to log into a non-existent account.
2. Adding a show/hide password control to the login form.
3. Fixing the extra-click login behavior caused by `/login?session=true&next=%2Flogin`.
4. Polishing the aesthetic/verse share sheet modal to match the requested black tighter UI.
5. Tidying auth copy for the login footer and backer-key fields.

## Fixed

### 1. Missing account vs incorrect password

Files:

- [identityService.js](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/services/identityService.js)
- [Login.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/pages/Login.jsx)

What changed:

- Backend login now returns:
  - `404 account_not_found` when no account exists for the submitted identifier
  - `400 password_login_unavailable` when an account exists but does not support password login
- The login page now maps `account_not_found` to the identifier field instead of showing an incorrect-password message.

Result:

- Users who mistype or enter a non-existent username/email now get a direct "No account found" error.

### 2. Password reveal toggle

Files:

- [Login.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/pages/Login.jsx)
- [App.css](/home/iamnaym0ri/projects/rora/rora-frontend/src/App.css)

What changed:

- Added a compact Lucide `Eye` / `EyeOff` toggle inside the password field.
- Styled it with no visible button chrome, a darker grey default icon, and a white hover/focus state.
- Added supporting auth-field styles so the icon toggle sits inside the input without breaking the existing layout.

Result:

- Passwords can now be revealed inline on the login page.

### 3. Extra login click after logout

Files:

- [Login.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/pages/Login.jsx)

Root cause:

- The login page was accepting `next=/login` as a valid post-auth destination.
- After a successful login, `navigate(nextPath || "/app")` could therefore navigate right back to `/login`.
- That made the first click appear to "just clear the URL" or do nothing, because the app successfully logged in but then redirected back onto the login route itself.

Fix:

- Added `resolvePostAuthPath(...)` on the login page.
- Auth-route targets such as `/`, `/login`, `/register`, `/register/complete`, and `/appeal` are now treated as invalid post-auth destinations.
- When the login page detects `next` pointing to an auth route, it strips that `next` query param from the URL with `replace: true`.

Result:

- The first successful login no longer bounces back to the login page when the URL contains `next=%2Flogin`.

### 4. Aesthetic verse share sheet polish

Files:

- [main.css](/home/iamnaym0ri/projects/rora/rora-frontend/src/main/main.css)

What changed:

- Tightened modal overlay padding.
- Switched the modal shell to a true black base.
- Reduced internal spacing on the share sheet header, profile panel, generic panels, preview panel, sections, and lanes.
- Kept the existing Lucide `X` close icon and added danger-style hover/focus styling:
  - red background tint
  - stronger red border
  - lighter red icon color
  - subtle lift and ring

Result:

- The aesthetic share sheet now reads darker, tighter, and closer to the requested black theme.

### 5. Auth copy cleanup

Files:

- [Login.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/pages/Login.jsx)
- [Register.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/pages/Register.jsx)
- [RegisterComplete.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/pages/RegisterComplete.jsx)

What changed:

- Updated the login footer CTA to read `Create an account`.
- Ensured there is explicit spacing between `New to Rora?` and the account-creation link.
- Renamed the backer field label from `Backer?` to `Backer key`.
- Added the placeholder `Thank you for your support :)` to both account-creation backer-key inputs.

### 6. Missing-account login messaging

Files:

- [identityService.js](/home/iamnaym0ri/projects/rora/backend-logic/roraArch/services/identityService.js)
- [Login.jsx](/home/iamnaym0ri/projects/rora/rora-frontend/src/pages/Login.jsx)
- [App.css](/home/iamnaym0ri/projects/rora/rora-frontend/src/App.css)

What changed:

- Tightened the backend `account_not_found` message to `This account does not exist.`
- Changed the login page to surface missing-account errors inline under the identifier field, matching the same red field-error treatment used elsewhere.
- The identifier border now turns red for missing-account failures because the error is attached to the email/username field.
- Missing-account copy is now dynamic:
  - `No account with this username exists.`
  - `No account with this email exists.`
- Kept incorrect-password behavior separate, so password mistakes still render under the password field instead of the header.
- Cleared the identifier/password error state as soon as the user edits the corresponding field.

## Verification

### Backend

Passed:

- `node --check backend-logic/roraArch/services/identityService.js`

### Confidence suite

Command:

- `node backend-logic/tests/confidence.mjs`

Result:

- New login UX confidence check passed.
- One unrelated pre-existing failure remains:
  - missing migration inventory file `20260316000016_rora_rls.sql`

### Frontend

Passed:

- `npm run build` in `rora-frontend`

Note:

- Existing Vite large-chunk warning remains, but the build succeeded.
