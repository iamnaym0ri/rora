CODEX COMMANDER SCRIPT — Auth Shell Premium Pass + Hide Google (UI only, no backend changes)

Mission
- Hide Google signup/login/connect options everywhere in the UI for now (do not delete routes or backend support).
- Redesign Login/Register pages into a premium dark “cinematic-ready” auth shell (Netflix/Roblox vibe) WITHOUT adding a background image yet.
- Preserve all auth functionality, routes, and existing flow logic.

Hard rules
- DO NOT remove backend endpoints or code paths for Google.
- DO NOT delete any OAuth logic; only hide Google UI entry points.
- DO NOT introduce bright blue accents. Keep Rora Main theme (black, thin borders, magenta accent).
- DO NOT change auth flow behavior (email signup wizard + discord oauth + register/complete).
- Keep responsive behavior: desktop centered card, mobile fluid.

————————————————————————————————————————————
0) Preflight (MANDATORY)
Inspect current auth-related files and identify where OAuth buttons are rendered.

Read:
- rora-frontend/src/main.jsx (routes)
- rora-frontend/src/pages/Login.jsx
- rora-frontend/src/pages/Register.jsx
- rora-frontend/src/pages/RegisterComplete.jsx
- rora-frontend/src/main/settings/SettingsPage.jsx (Connected Accounts)
- rora-frontend/src/main/utils/backendUrl.js (if used for redirect building)
- rora-frontend/src/Auth.jsx (auth context + refresh/set)
- rora-frontend/src/main/main.css and rora-frontend/src/App.css (current styles)

Output in your working notes:
- List every place Google appears in UI (login/register/register-complete/settings).
- Confirm Discord remains visible and working.

————————————————————————————————————————————
1) Hide Google UI (without deleting code)
Goal: Google should not appear as an option anywhere in the UI. Discord remains. Email/password remains.

1.1 Login page
- Remove/hide “Continue with Google” button/CTA.
- Keep “Continue with Discord”.
- Keep email/password login.

1.2 Register wizard (step 1)
- Remove/hide “Continue with Google”.
- Keep “Continue with Discord”.
- Keep email/password signup flow.

1.3 RegisterComplete (/register/complete)
- If UI shows provider label/tiles, ensure it does not advertise Google.
- Still handle `via=google` gracefully (defensive):
  - If a user somehow arrives with via=google but Google is hidden, show a neutral message:
    “This signup method is currently unavailable.”
  - Provide link back to /register.

1.4 Settings (Connected Accounts)
- Hide “Connect Google” CTA/button.
- Keep “Connect Discord” CTA/button.
- Do not remove underlying connect routes.

1.5 Feature flag (optional but recommended)
Implement a frontend-only flag so we can re-enable Google later without rewiring:
- Add constant in rora-frontend/src/main/utils/authProviders.js (new):
  - AUTH_PROVIDER_FLAGS = { google: false, discord: true }
- Or derive from env:
  - VITE_AUTH_GOOGLE_ENABLED (default "0")
  - VITE_AUTH_DISCORD_ENABLED (default "1")
Use whichever is simplest, but keep it local to frontend.

Deliverable for this section:
- Google UI is hidden everywhere, but existing Google code/flows remain intact and won’t crash.

————————————————————————————————————————————
2) Premium Auth Shell Redesign (cinematic-ready, no background art yet)

Goal
Transform login/register into a consistent premium auth experience with layered shell structure:
- auth-shell
  - auth-background-layer (dark fill for now)
  - auth-overlay-layer (subtle for now, future-ready)
  - auth-content-layer
    - logo (existing Rora name treatment, cleaner)
    - auth-card (form)

2.1 Create shared layout components
Create:
- rora-frontend/src/pages/auth/AuthShell.jsx (new)
- rora-frontend/src/pages/auth/AuthCard.jsx (optional new helper, if useful)

AuthShell responsibilities:
- Full screen: min-height: 100vh
- Centers content
- Provides layered structure (even if background is only dark fill now)
- Positions logo above card with breathing room
- Provides max-width 420–480px for card
- Uses left-aligned card content (premium look)

2.2 Refactor Login/Register/RegisterComplete to use AuthShell
- Login.jsx: wrap in <AuthShell>
- Register.jsx: wrap in <AuthShell>
- RegisterComplete.jsx: wrap in <AuthShell> (same style, consistent)

2.3 Styling (auth-only styles, don’t break app)
Implement styles in ONE place (preferred):
- rora-frontend/src/main/main.css (auth section) OR new auth.css imported by those pages

Class naming suggestion:
- .auth-shell
- .auth-bg
- .auth-overlay
- .auth-content
- .auth-brand
- .auth-card
- .auth-title
- .auth-subtitle
- .auth-error
- .auth-field
- .auth-input
- .auth-btn-primary
- .auth-btn-secondary
- .auth-oauth-row
- .auth-footer

Style requirements:
- Background fallback: #050505 to #0a0a0a (subtle tonal shift ok, no gradients that look “flashy”)
- Card background: rgba(8,10,14,0.82) (or very dark solid)
- Border: rgba(255,255,255,0.10)
- Radius: 16–20px
- Soft shadow: subtle, not glowing
- Text primary: #f5f7fb
- Text secondary: rgba(255,255,255,0.72)
- Accent: Rora magenta (reuse existing star/icon accent value)
- Inputs:
  - background rgba(255,255,255,0.03)
  - border rgba(255,255,255,0.10)
  - focus ring/border: magenta, low opacity (no blue)
- Buttons:
  - Primary should feel “confident” and premium (dark + magenta edge)
  - Secondary is subtle
- Error area:
  - Dark red/amber toned border (no bright red block)
  - Inline error text remains readable

2.4 Mobile behavior
- Reduce padding
- Card width: 100% minus side padding
- Logo remains centered
- Maintain readable spacing and tap targets

2.5 Keep logic intact
- Do not change endpoint calls or the step wizard logic.
- Only restructure presentation and shared layout wrappers.

Deliverable for this section:
- Login/Register/RegisterComplete all share the same premium shell.
- The app feels “ready for background art later” without needing it now.

————————————————————————————————————————————
3) Verification Checklist (must do)
- Run: npm --prefix rora-frontend run -s build
- Manually verify in browser:
  - /login renders new premium shell, Google button NOT visible, Discord visible
  - /register renders premium shell, Google NOT visible, Discord visible
  - Email signup step flow still works visually (Step 1/2/3)
  - /register/complete renders premium shell and handles missing/expired token
  - Settings “Connected Accounts” shows Discord connect, Google hidden
- Ensure no console errors from missing Google UI components.

————————————————————————————————————————————
4) Output
Produce a short report:
- Files changed
- Where Google was hidden
- Screenshot notes (optional)
- Any follow-up TODOs for when Google is re-enabled (flip flag/env, add button back)

End.