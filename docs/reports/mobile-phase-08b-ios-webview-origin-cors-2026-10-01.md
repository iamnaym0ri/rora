# Phase 8B: production CORS allows the iOS WebView origin `capacitor://app.rorasocial.com`

October 1, 2026. Executed on the remote Rora server at the iMac's request, relayed by the owner with
the explicit approval line: *"I approve adding capacitor://app.rorasocial.com to the production
API's CORS allowlist as described below."*

**Status: FIXED (server configuration).** The iPhone half (real login, session-cookie persistence,
authenticated API and media, logout) is **not yet proven**. Only the iMac can prove it on the device.

## Why

iOS login failed with `403 csrf_invalid`. WKWebView treated the API's cookies as third-party for a
document at `capacitor://localhost`, so the `XSRF-TOKEN` cookie never came back. The iMac moved the
iOS document origin to `capacitor://app.rorasocial.com` (branch `ios/phase-8b-device-testing`,
commit `46a148a2`, not yet integrated here). The production API refused that origin.

## Verified before changing anything

| Check | Result |
| --- | --- |
| `parseNativeOrigin("capacitor://app.rorasocial.com")` (`backend-logic/mobileArch/webViewOrigins.js`) | returns exactly `capacitor://app.rorasocial.com` |
| Same parser on `null`, `*`, and a value with a path | `null` for all three (rejected) |
| `configuredNativeOrigins` on the proposed value | `["https://localhost","capacitor://localhost","capacitor://app.rorasocial.com"]` |
| Live `RORA_NATIVE_APP_ORIGINS` on Railway `rora` | `https://localhost,capacitor://localhost` |
| Live `FRONTEND_ALLOWED_ORIGINS` / `FRONTEND_ORIGIN` / `FRONTEND_URL` | `https://join.rorasocial.com,https://app.rorasocial.com` / `https://rorasocial.com` / `https://rorasocial.com` |
| Deployed backend before the change | `/health` `deployedSha 72f6ba7a3a57f3ddbda33f2877341f0608dbf938` |
| Backend paths changed between `72f6ba7a` and `main` `637f7fe2` | none (two docs commits: `86bc71b7`, `637f7fe2`) |
| Baseline probe, 19:02:32Z | `capacitor://app.rorasocial.com` refused (no `Access-Control-Allow-Origin`); the six existing origins allowed |

**Other origin gates.** I searched every tracked backend source file. The global `cors()` in
`backend-logic/server.js` (lines 133–165) is the **only** origin gate.

- It matches exact strings after trimming a trailing slash.
- It allows requests with no `Origin` header (native HTTP clients).
- It answers `cb(null, false)` for everything else.
- `roraArch/mainController.js:841` only logs the origin.

CSRF is the cookie/header double-submit (`GET /rora/main/csrf` sets `XSRF-TOKEN`). It does not
check the origin, and it was not touched. `/media` is mounted after `cors()` (lines 167 and 471),
so it inherits the same allowlist.

**Media CORP was deliberately left alone.**
- Private byte routes still send `Cross-Origin-Resource-Policy: same-site`, because
  `RORA_MEDIA_PRIVATE_CORP` is unset.
- Native images load through a credentialed `fetch` into a blob. That is a CORS request, which CORP
  does not govern (`docs/mobile/phase3-handoff.md`, "blob — native images").
- Video over a cross-site WebView remains the open decision recorded in Phase 2 and Phase 4. This
  change neither closes it nor widens it.

## The change

One variable on one service: Railway project `694d97d3-…`, environment `85b92c97-…`, service
`rora` (`6c69ae7e-…`). It was written with a single `variableUpsert`, which cannot clobber other
variables.

| | `RORA_NATIVE_APP_ORIGINS` |
| --- | --- |
| Before | `https://localhost,capacitor://localhost` |
| After | `https://localhost,capacitor://localhost,capacitor://app.rorasocial.com` |

- Upsert at 2026-10-01T19:03:20Z with deploys enabled.
- Deployment `8e5fcccb` went INITIALIZING → BUILDING → DEPLOYING → **SUCCESS at 19:04:58Z**. It built
  `main` `637f7fe2`, which is code-identical to `72f6ba7a` on every backend path.
- `/health`: `deployedSha 637f7fe20d5f527765583dc18201f5a00e4db374`, `status ok`.

**Not changed:**
- No code.
- `FRONTEND_*` variables.
- CSRF, authentication, session-cookie attributes, CORP.
- The push dispatcher and every other service.
- No wildcard and no `null` origin was added.

## Evidence after deploy (19:05:03Z, sanitized)

Probe 1: `GET https://api.rorasocial.com/rora/main/csrf` with `Origin: <o>`.
Probe 2: `OPTIONS https://api.rorasocial.com/rora/main/login` with
`Access-Control-Request-Method: POST` and
`Access-Control-Request-Headers: content-type,x-csrf-token,x-request-id,x-requested-with,x-rora-client`.

Cookie values are redacted. Only the name and attributes are shown.

| Origin | GET `/csrf` | `Allow-Origin` / `Allow-Credentials` | OPTIONS `/login` | Preflight `Allow-Origin` | Allowed headers echoed |
| --- | --- | --- | --- | --- | --- |
| `capacitor://app.rorasocial.com` (new) | 200 | `capacitor://app.rorasocial.com` / `true` | **204** | `capacitor://app.rorasocial.com` | all five |
| `capacitor://localhost` | 200 | same origin / `true` | 204 | same origin | all five |
| `https://localhost` | 200 | same origin / `true` | 204 | same origin | all five |
| `https://rorasocial.com` | 200 | same origin / `true` | 204 | same origin | all five |
| `https://app.rorasocial.com` | 200 | same origin / `true` | 204 | same origin | all five |
| `https://join.rorasocial.com` | 200 | same origin / `true` | 204 | same origin | all five |
| `https://evil.example` | 200 | **none** | 200 | **none** | none |
| `null` | 200 | **none** | 200 | **none** | none |
| `capacitor://evil.example` | 200 | **none** | 200 | **none** | none |

- Preflight methods for allowed origins: `GET,HEAD,PUT,PATCH,POST,DELETE`.
- Every `/csrf` response sets `XSRF-TOKEN=<redacted>; Path=/; Secure; SameSite=None`. CORS does not
  stop the server from answering; it stops a browser from reading the answer. That is why the
  refused origins still show a 200 with no `Allow-Origin`, which is unchanged from before.

Media router: `GET /media/delivery-status/cors-probe-nonexistent` returned 404 in both cases. With
`Origin: capacitor://app.rorasocial.com` it carried `Allow-Origin` and `Allow-Credentials: true`.
With `Origin: https://evil.example` it carried neither.

Baseline, for comparison (19:02:32Z): the new origin returned GET 200 / OPTIONS 200 with no
`Allow-Origin` and no `Allow-Credentials`. Every other row matched the table above.

## Observation (no change made)

`parseNativeOrigin` rejects a bare `*`. It does accept a literal `*` inside a non-special-scheme host:
`capacitor://*.rorasocial.com` parses to itself.

This is inert today. The allowlist is an exact string comparison, no WebView sends that `Origin`,
and the live value contains no such entry. It is recorded so a later edit to the matcher (for
example, suffix matching) does not turn it into a real wildcard.

## Rollback

Set `RORA_NATIVE_APP_ORIGINS` on `rora` back to `https://localhost,capacitor://localhost`, then let it
redeploy. As with any production environment change, this needs the owner's go-ahead first.

## Still open: on the iPhone, iMac session

This receipt proves the API answers the new origin correctly. It does **not** prove that WKWebView now
keeps the session cookie. The iMac session must prove these on the real iPhone:

1. Real login (no `403 csrf_invalid`).
2. The session cookie survives a relaunch.
3. An authenticated API read and a private image (blob path) load.
4. Logout clears the session.

The `ios/phase-8b-device-testing` branch (`46a148a2`) still needs to be pushed and integrated before
any build from `main` carries the new origin.
