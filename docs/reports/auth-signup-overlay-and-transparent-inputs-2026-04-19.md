# Auth Signup Overlay + Transparent Input Styling

Date: 2026-04-19

## Scope

Address two auth UI issues:
- convert the signup-closed state into a centered modal overlay with a lightly blurred backdrop instead of replacing the register form card
- remove filled input backgrounds in the auth login/register UI, including browser autofill states seen on desktop and iPad

## Fixed

### Signup-closed modal overlay

Added a reusable auth overlay component and shared signup-availability loader so the closed-signup experience now behaves as a proper centered modal.

What changed:
- added `rora-frontend/src/pages/auth/SignupClosedOverlay.jsx`
- added `rora-frontend/src/pages/auth/signupAvailability.js`
- updated `rora-frontend/src/pages/Register.jsx`
- updated `rora-frontend/src/pages/Login.jsx`

Behavior now:
- direct visits to `/register` still render the auth shell, but a centered signup-closed overlay appears over it when the backend reports `waitlist_only`
- pressing `Create an account` from login now checks signup availability first and opens the overlay immediately when signups are closed, instead of routing into the register flow first
- provider-based signup actions launched from the login guard path also respect the same availability gate

Visual treatment:
- blurred black backdrop so the auth shell and logo remain faintly visible behind it
- black modal card
- overlay actions no longer inherit the global blue link hover
- hover treatment now shifts border and text toward the existing Rora pink accent

### Transparent auth inputs

Updated the auth field styling in `rora-frontend/src/App.css` so login/register inputs remain transparent instead of filling with dark blue or cream-toned backgrounds.

What changed:
- auth input base background changed from translucent fill to transparent
- focus state kept the accent border/outline without reintroducing a field fill
- added placeholder styling for the transparent treatment
- added WebKit autofill overrides so entered/autofilled credentials do not paint a Safari/Chrome background block

Impact:
- desktop login no longer shows the blue-ish filled input background after entering credentials
- iPad/WebKit autofill no longer paints the cream-colored field fill over auth inputs
- the auth field look is now consistently transparent in both typed and autofilled states

### Visual test support

Updated `rora-frontend/tests/visual/helpers.ts` so unauthenticated visual tests explicitly mock `GET /rora/main/auth/signup/mode`.

This keeps auth visual runs deterministic now that both login and register read signup availability.

## Verification

Ran:
- `npm run build` in `rora-frontend` — passed
- `npx eslint src/pages/Login.jsx src/pages/Register.jsx src/pages/auth/SignupClosedOverlay.jsx src/pages/auth/signupAvailability.js` in `rora-frontend` — passed

Notes:
- the frontend build still reports the existing large-chunk Vite warning, but the build completed successfully
- visual/browser tests were not rerun in this pass

## Partially fixed

- the overlay now triggers immediately from the login page `Create an account` action because signup availability is prefetched and rechecked on click
- direct deep links to `/register` still depend on the signup-mode fetch resolving before the overlay appears, though the shared cache reduces repeat-visit delay

## Deferred

- no broader redesign was made to other auth buttons outside the main signup entry paths
- no snapshot updates were generated for the visual auth suite in this pass

## Audit mismatch

- none found for the reviewed signup-mode contract
- frontend behavior still defers to the backend `signup_waitlist_only` guard as the source of truth
