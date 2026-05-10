# Channel Hub Local Auth / CSRF Debug Report

Date: 2026-05-10
Branch: `phase11ux/chat-community`

## Verdict

Partially fixed and ready for a real browser login retest.

The CSRF failure root cause was a local topology mismatch plus browser-rejected
local HTTP cookies:

- The login page was opened at `http://100.70.158.44:5173`.
- `rora-frontend/.env.local` pointed `VITE_BACKEND_URL` and
  `VITE_API_BASE_URL` at `http://127.0.0.1:5000`.
- The backend minted local CSRF cookies as `SameSite=None` without `Secure`.
  Browsers reject that combination on plain HTTP, so the POST can carry a token
  header while the required CSRF cookie is missing.
- The backend session cookie was also always `secure: true`, which would prevent
  HTTP local login sessions from sticking even after CSRF passed.

## Files Inspected

- `rora-frontend/src/axios.jsx`
- `rora-frontend/src/Auth.jsx`
- `rora-frontend/src/pages/Login.jsx`
- `rora-frontend/src/main/utils/backendUrl.js`
- `rora-frontend/.env.local`
- `rora-frontend/vite.config.js`
- `backend-logic/server.js`
- `backend-logic/middlewares/csrfDoubleSubmit.js`
- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/services/identityService.js`

## Auth Flow Findings

- Frontend base URL comes from `VITE_BACKEND_URL`.
- Login posts to `/rora/main/login` through the shared axios instance.
- Axios has `withCredentials: true`.
- Unsafe requests fetch `GET /rora/main/csrf` when no CSRF token is available.
- The frontend sends `X-CSRF-Token`.
- Backend expects `XSRF-TOKEN` or legacy `csrf_token` cookie plus
  `x-csrf-token` header.
- Backend CORS allowlist includes `http://100.70.158.44:5173` and
  `http://localhost:5173`.
- Backend binds `app.listen(PORT, "0.0.0.0")`.

## Env Vars Involved

Observed safe local values:

- `backend-logic/.env`: `PORT=5000`
- `rora-frontend/.env.local`, before fix:
  - `VITE_BACKEND_URL=http://127.0.0.1:5000`
  - `VITE_API_BASE_URL=http://127.0.0.1:5000`
  - `VITE_API_URL=http://100.70.158.44:5000`
- `rora-frontend/.env.local`, after fix:
  - `VITE_BACKEND_URL=http://100.70.158.44:5173`
  - `VITE_API_BASE_URL=http://100.70.158.44:5173`
  - `VITE_API_URL=http://100.70.158.44:5173`
  - `VITE_DEV_BACKEND_URL=http://127.0.0.1:5000`
- `backend-logic/.env`, after fix:
  - `ALLOW_INSECURE_LOCAL_COOKIES=1`

No secrets were printed in this report.

## Fix Applied

- Updated `rora-frontend/.env.local` to use the Tailscale backend origin
  consistently.
- Updated backend CSRF cookie options:
  - default: `secure: true`, `sameSite: "none"`
  - explicit local opt-in: `secure: false`, `sameSite: "lax"` when
    `ALLOW_INSECURE_LOCAL_COOKIES=1`
- Updated backend session cookie options with the same explicit local opt-in.
- Updated `rora-frontend/vite.config.js` so `/rora`, `/verses`, `/api`, and
  `/uploads` proxy to the local backend in dev. This keeps browser requests on
  the reachable Vite origin and avoids direct `:5000` browser traffic.
- Updated the Channel Hub local testing runbook with an Auth / CSRF local dev
  setup section.

## Requests Observed

After restarting backend and frontend:

- `ss -ltnp` showed:
  - `0.0.0.0:5000`
  - `0.0.0.0:5173`
- CORS preflight to `/rora/main/login` with
  `Origin: http://100.70.158.44:5173` returned `204` with:
  - `Access-Control-Allow-Origin: http://100.70.158.44:5173`
  - `Access-Control-Allow-Credentials: true`
  - requested CSRF/content headers allowed
- `GET /rora/main/csrf` returned `200` with:
  - `Set-Cookie: XSRF-TOKEN=...; Path=/; SameSite=Lax`
  - JSON token payload
- Dummy credential login with matching cookie and `X-CSRF-Token` returned:
  - `404`
  - `{"message":"This account does not exist.","code":"account_not_found"}`
- Dummy credential login through Vite
  `POST http://127.0.0.1:5173/rora/main/login` also returned `account_not_found`.

That proves the request passed CSRF and reached the credential lookup.

## Remaining Blocker

Real login was not proven because no real password was used. The exact remaining
manual verification is to clear browser storage, open
`http://100.70.158.44:5173/login`, and log in with a real account.

One command-environment finding explains the previous timeout: host-level curl
to `http://100.70.158.44:5000` timed out from this shell, while Vite proxy
requests through `:5173` worked. The selected topology no longer requires the
browser to reach backend port `5000`.

## Commands To Reproduce

Start services:

```
cd backend-logic
npm run dev

cd ../rora-frontend
npm run dev -- --host 0.0.0.0 --port 5173
```

Probe CSRF/CORS:

```
curl -i -sS --max-time 5 -X OPTIONS http://127.0.0.1:5000/rora/main/login \
  -H 'Origin: http://100.70.158.44:5173' \
  -H 'Access-Control-Request-Method: POST' \
  -H 'Access-Control-Request-Headers: content-type,x-csrf-token,x-requested-with'

curl -i -sS --max-time 5 -c /tmp/rora_csrf_cookie.txt \
  http://127.0.0.1:5000/rora/main/csrf \
  -H 'Origin: http://100.70.158.44:5173' \
  -H 'X-Requested-With: XMLHttpRequest'
```

## Can Channel Hub Manual Testing Continue?

Yes, after a real browser login succeeds. The local backend/frontend topology is
now consistent for Channel Hub testing, and the CSRF probe reaches auth instead
of failing in middleware.
