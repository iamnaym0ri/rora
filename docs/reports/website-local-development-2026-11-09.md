# Website local development repair — 2026-11-09

Historical report. The checkout and configuration described here were superseded
by [workspace consolidation on 10 November](workspace-consolidation-2026-11-10.md).
The current development proxy lives in `vite.website.config.mjs`; the released
`vite.config.js` is unchanged.

## Result and scope

The existing Vite server at `http://localhost:5173` now renders the Rora login
page and connects to the hosted backend. `http://127.0.0.1:5173` was also verified.
The owner selected the hosted backend with existing accounts/data and explicitly
excluded backend and phone UI changes.

Changes are confined to website development configuration and documentation.
No backend files, application components, phone styles, native projects,
production environment variables, or deployed services were changed.

## Fixed

1. **Missing installed dependencies.** The frontend's package manifest and lockfile
   already declared the mobile dependencies, but this checkout's `node_modules`
   lacked ten Capacitor packages and TypeScript. Browser requests for
   `src/platform/native.js`, `NativePlatformBridge.jsx`, `mobileOAuth.js`, and
   `axios.jsx` returned HTTP 500 and Vite displayed an error overlay. Ran
   `npm ci --no-audit --no-fund` in `rora-frontend`; package manifests and lockfile
   were unchanged. The browser can now import these shared modules.
2. **Local-to-hosted API CORS failures.** The existing environment pointed directly
   to `https://api.rorasocial.com`, whose responses did not allow the local browser
   origins. Added an opt-in website development proxy to `vite.config.js`.
   `VITE_DEV_BACKEND_URL` is now loaded from Vite environment files. During
   `vite serve`, both frontend API base values resolve to `window.location.origin`,
   and Vite forwards `/rora/`, `/verses/`, `/api/`, `/uploads/`, and `/media/`
   requests to the selected backend. The `/rora/` prefix includes realtime.
   This also covers call sites that require a nonempty absolute API base.
3. **Local cookie handling.** The opt-in proxy removes upstream cookie Domain
   attributes so cookies belong to the local host. It retains Secure, SameSite,
   and HttpOnly attributes, forwards normal cookie/CSRF headers, and verifies the
   upstream TLS certificate. No auth or CSRF checks were disabled.
4. **Local setup instructions.** Added website development instructions to
   `rora-frontend/README.md`, including dependency installation, the exact dev
   command, proxy configuration, and sign-in constraints.

## Files

- Tracked: `rora-frontend/vite.config.js`.
- Tracked: `rora-frontend/README.md`.
- Local and gitignored: `rora-frontend/.env.development.local`, containing
  `VITE_DEV_BACKEND_URL=https://api.rorasocial.com`.
- This report.

The existing `.env` and `.env.local` were not edited. The running Vite server
reloaded the configuration and remains available on port 5173.

## Verification

| Check | Result |
| --- | --- |
| `npm ls --depth=0` | All declared frontend dependencies installed; no unmet dependencies. |
| Chromium/Playwright against both loopback hostnames | Login form rendered, no Vite overlay, no failed network requests, no uncaught page exceptions, no CORS failures. |
| Hosted provider, signup-mode, and OAuth link-context reads through the proxy | HTTP 200. |
| Hosted `/rora/main/me` while signed out | HTTP 401, expected; readable API response rather than CORS/network failure. |
| Hosted `/rora/main/csrf` | HTTP 200; returned token matches the browser's local XSRF cookie. Token values were not retained in this report. |
| Isolated local HTTP stub with a separate Vite server and Chromium | All proxy prefixes reached the stub. Session and CSRF cookies were re-scoped to loopback, preserving Secure/SameSite/HttpOnly. A POST carried the session cookie, CSRF cookie/header, and unchanged JSON body. This test made no hosted writes. |
| Resolved production and native-trial build configs, explicitly setting `VITE_DEV_BACKEND_URL` | Neither API base was overridden. No production or mobile build was run. |
| Resolved dev config with the opt-in disabled | Direct API configuration retained; proxy fallback remains `http://127.0.0.1:5000`. |
| `node --check vite.config.js` | Passed. |
| `git diff --check -- rora-frontend/vite.config.js rora-frontend/README.md` | Passed. Unrelated existing whitespace issues in the owner's notes were left alone. |

## Unverified and deferred

- Authenticated Main pages and a real account/password sign-in were not exercised:
  the verification used a fresh signed-out browser. Cookie transport was verified
  against the local stub, and real hosted CSRF issuance was verified separately.
- Provider OAuth callbacks remain configured for the hosted deployment. The local
  proxy does not change provider registrations or callback destinations. Use
  account/password sign-in for local website work.
- Hosted API writes from the local website affect live accounts/data. Verification
  did not submit posts, change account settings, or sign in to an account.
- Use the verified loopback URLs. Arbitrary LAN HTTP origins were not tested and
  may not accept the retained Secure cookies.

## Repository state mismatch

This checkout is on local `main` at `3bec2537`. The locally recorded `origin/main`
is 530 commits ahead (`git rev-list --left-right --count HEAD...origin/main`:
`0 530`). No fetch, pull, merge, reset, or source synchronization was performed.
Existing edits in the owner's notes, light-theme CSS, and visual mocks were
preserved. Reconcile the intended source revision before substantial page UI work;
updating the checkout would include backend/mobile changes outside this task.

## Run again

```sh
cd /home/iamnaym0ri/projects/rora/rora-frontend
npm run dev -- --port 5173 --strictPort
```

The current server is already running; refresh the browser to use it.
