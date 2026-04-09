# Share Profile Guest Auth Theme And Shell Polish — 2026-04-08

## Scope

Follow-up UI polish pass for the shared-profile guest/share experience.

This pass focused on:

- restyling the guest auth popup to match the real Rora login page treatment
- restoring missing navbar affordances on guest shared-profile view
- preserving the existing deep-link return behavior so login/signup returns to the same profile and normal profile chrome restores after auth

---

## Fixed

### 1. Guest profile auth popup now matches the real Rora login styling

Old behavior:

- the guest interaction gate used a generic surface modal with chip pills and simple CTA buttons
- it did not visually match the real login page

New behavior:

- the popup now uses the same auth-entry visual language as the real login screen
- it presents a `Rora Main` kicker, login-style heading/copy, neutral auth notice, and login/create-account CTAs styled with the shared auth classes

Implementation:

- `rora-frontend/src/main/sections/ProfileSection.jsx`
- `rora-frontend/src/main/main.css`

### 2. Guest shared-profile navbar now keeps the missing shell controls visible

Old behavior:

- guest shared-profile mode hid the inbox and create actions entirely
- the right island only showed `Sign Up` / `Log In`
- settings was missing, making the shell feel incomplete relative to the real profile page

New behavior:

- inbox and create now remain visible in the top chrome during guest shared-profile mode
- main settings now appears on the right island alongside `Sign Up` / `Log In`
- pinned quick access remains intentionally hidden in guest mode

Interaction behavior:

- these guest-only shell controls preserve the current shared profile as the `next` target by routing through the guest share auth flow

Implementation:

- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/main.css`

### 3. Authenticated return behavior remains intact

Confirmed behavior:

- guest shared-profile auth CTAs still carry the current profile path as the continuation target
- once the user is authenticated, guest/share mode chrome falls away automatically
- the sign-up/log-in buttons disappear
- the normal profile shell returns, including the usual pinned workbench behavior and unrestricted profile interactions

---

## Deferred

### 1. Search overlay and other broader guest-shell behaviors were not redesigned

Reason:

- this pass targeted the popup theme match and the visibly missing navbar controls only

---

## Files Changed

- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/sections/ProfileSection.jsx`
- `rora-frontend/src/main/main.css`

---

## Verification

Executed:

- `npm run build` in `rora-frontend`

Results:

- frontend production build passed successfully
- the existing Vite chunk-size warning remains, but no new build errors were introduced
