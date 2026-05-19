# Channel Hub Local Login 500 Debug Report

Date: 2026-05-10
Branch: `phase11ux/chat-community`

## Verdict

Partially fixed. The backend 500 root cause was identified, but real browser
login is still blocked by local upstream connectivity to Supabase.

## Root Cause

`POST /rora/main/login` reaches the local backend through Vite and passes CSRF.
The 500 occurs when the backend tries to call Supabase over HTTPS from the local
dev box:

```
TypeError: fetch failed
Caused by: ConnectTimeoutError: Connect Timeout Error
attempted address: tsghhaohnxlbdsrawsbc.supabase.co:443
```

Independent host probes also failed:

```
curl -I --max-time 10 https://tsghhaohnxlbdsrawsbc.supabase.co
curl -I --max-time 10 https://tsghhaohnxlbdsrawsbc.supabase.co/rest/v1/
```

Both timed out during resolution/connect. This is a local DNS/egress blocker,
not a CSRF failure and not a Channel Hub recipe failure.

## Backend Stack Trace Summary

Captured from visible `npm run dev` backend logs:

- Context: `login`
- Error: `TypeError: fetch failed`
- Cause: `UND_ERR_CONNECT_TIMEOUT`
- Host: `tsghhaohnxlbdsrawsbc.supabase.co:443`
- Request: `POST /rora/main/login`
- Result: backend returned `500` with `login_unavailable`

No secrets or real passwords were printed.

## Files Inspected

- `backend-logic/server.js`
- `backend-logic/middlewares/csrfDoubleSubmit.js`
- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/services/identityService.js`
- `backend-logic/roraArch/models/identityModel.js`
- `backend-logic/roraArch/contracts/sessionUser.js`
- `backend-logic/shared/rateLimit.js`
- `rora-frontend/src/axios.jsx`
- `rora-frontend/vite.config.js`
- `rora-frontend/.env.local`
- `backend-logic/.env`

## Files Changed

- `backend-logic/roraArch/services/identityService.js`
- `backend-logic/.env` (ignored local-only)
- `docs/self-verse-design/chat-community/recipes/channel_hub/qa/channel_hub_local_testing_runbook.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_local_login_500_debug_report.md`

Earlier local-auth pass changes remain in:

- `backend-logic/server.js`
- `backend-logic/middlewares/csrfDoubleSubmit.js`
- `rora-frontend/vite.config.js`
- `rora-frontend/.env.local` (ignored local-only)

## Exact Fix Applied

- Set ignored local `backend-logic/.env` `REDIS_URL=` so local login no longer
  repeatedly tries the unreachable Railway internal Redis hostname before
  falling back to memory.
- Hardened login profile loading so a valid user missing a `user_profiles` row
  does not get a 500. The login now continues with default profile data only for
  the already-recognized missing-profile `PGRST116`/`0 rows` case. Other profile
  errors still throw and are logged.

This does not weaken CSRF, disable auth, or bypass password verification.

## Verification

Passed:

- Backend started on `0.0.0.0:5000`.
- Vite stayed on `0.0.0.0:5173`.
- `GET /rora/main/csrf` through Vite returned `200` and set `XSRF-TOKEN`.
- Dummy unknown account login passes CSRF and reaches auth lookup.
- Known public username with deliberately wrong password returned
  `401 invalid_credentials` when Supabase connectivity was available.
- Direct session-store set/destroy against the existing Postgres session store
  succeeded.
- Known public username dependency check showed:
  - user found
  - profile row present
  - no blocking moderation state
- `node --check` passed for changed backend files.

Blocked:

- Real login was not proven because no real password was used.
- Current local box cannot reliably resolve/connect to the Supabase HTTPS host,
  and the captured login 500 is from that upstream timeout.

## URL To Use

Use:

```
http://100.70.158.44:5173/login
```

The login POST should be:

```
http://100.70.158.44:5173/rora/main/login
```

Vite proxies that request to backend `http://127.0.0.1:5000`.

## Remaining Blocker

Fix local DNS/egress to:

```
tsghhaohnxlbdsrawsbc.supabase.co:443
```

Until that host resolves/connects reliably from the backend process, local login
can still return `500` even though CSRF, proxying, bcrypt, and session-store
plumbing are working.

## Can Channel Hub Manual Testing Continue?

Not yet. Channel Hub manual testing can continue after real browser login
succeeds from the same local topology.
