# Local website CSRF repair — 10 November 2026

## Result

Fixed the local development proxy for HTTP access at
`http://100.70.158.44:5173` over the owner's Tailscale connection. This is the
Windows host forwarding to WSL. The browser
now retains the CSRF cookie and the actual application Axios client passes
the backend's CSRF validation on the login route.

The backend, origin allowlist, production environment, application source and
phone/tablet outputs are unchanged. Both phone freeze checks pass. No commits,
pushes, deployments or reference recordings were performed for this repair.

## Owner address correction

The first probes and configuration used WSL's own Tailscale address,
`100.101.215.2`. The owner clarified that their browser uses the Windows host,
`100.70.158.44`. The local cookie opt-in and README now use the Windows address
only. Vite restarted automatically after that environment change.

Verified through the actual Windows URL in Chromium: the CSRF cookie is stored
on `100.70.158.44` and matches the returned token; the application's empty login
POST passes CSRF and receives the expected 400 body-validation response; an
incorrect token still receives 403 `csrf_invalid`. The WSL address is no longer
opted into HTTP cookie rewriting. The receipt is
`windows-host-verification.json` in the evidence directory below.

## Cause and reproduction

The hosted backend issues the session and CSRF cookies with `Secure` and
`SameSite=None`. Chromium accepts these on its trusted loopback origins, but
rejects them on a plain HTTP Tailscale IP address. The earlier proxy removed
the upstream cookie domain but retained those HTTPS-only attributes.

Before the repair, a fresh Chromium context at `100.101.215.2:5173` received a
200 response and token from `/rora/main/csrf`, but retained no `XSRF-TOKEN`
cookie. An empty login POST carrying the returned header token failed with
403 `csrf_invalid`. The same probe at localhost passed CSRF and reached the
expected 400 `validation_error` for the deliberately empty body.

The site's API requests already travel through its same-origin Vite proxy.
The observed error comes from the backend's cookie/header comparison, not
browser CORS enforcement or an allowed-frontend-origins rejection.

## Changes

- `rora-frontend/vite.website.config.mjs`: added an explicit HTTP development
  host allowlist, `VITE_DEV_HTTP_COOKIE_HOSTS`. For an opted-in HTTP Host only,
  proxy responses remove `Secure` and change `SameSite=None` to `SameSite=Lax`
  on `XSRF-TOKEN`, legacy `csrf_token`, and `connect.sid` cookies.
- Cookie values, paths, expiry and the session cookie's `HttpOnly` attribute
  remain intact. Unrelated cookies, non-opted-in hosts, and HTTPS requests
  keep their existing attributes. Upstream TLS verification stays enabled;
  the proxy neither synthesizes CSRF tokens nor injects validation headers.
- Set `VITE_DEV_HTTP_COOKIE_HOSTS=100.70.158.44` in the existing gitignored
  `.env.development.local`, preserving its other settings. This is the sole
  opted-in host, and the override exists only in the development configuration.
- Updated the frontend README with the Tailscale setup and scope.
- Added five focused tests in
  `rora-frontend/scripts/dev/websiteProxyCookies.test.mjs` covering cookie
  preservation, exact host opt-in, HTTPS, unrelated cookies and malformed input.

Vite detected both configuration changes and restarted successfully. Port 5173
and hot updates remain available.

## Verification

1. All five cookie-policy tests passed under Node 22.23.4.
2. In a fresh browser at the Tailscale address, the CSRF cookie is now present,
   matches the endpoint's token, and has local `SameSite=Lax` attributes.
3. An empty POST through the application's real Axios instance now reaches
   backend body validation: 400 `validation_error`, rather than 403 CSRF failure.
   This deliberately supplies no credentials or account identifier.
4. Negative probes with a missing or incorrect CSRF header still return
   403 `csrf_invalid`. Backend CSRF enforcement remains active.
5. Localhost retains its original `Secure; SameSite=None` CSRF cookie and also
   reaches the expected login body-validation response. The localhost probe
   observed a token rotation during initial page requests; its actual Axios
   request used the current cookie and passed validation.
6. `phone:freeze-check` passed: 152 app files and 192 phone/tablet website files
   remain byte-identical; native shells and locked dependencies are unchanged.
7. `phone:freeze-gate` passed. No desktop modules exist yet, so this remains
   the documented no-desktop-modules gate result.
8. Scoped product-source/lockfile/manifest diffs are empty, the local environment
   file remains ignored, and `git diff --check` passes.

An authenticated sign-in with the owner's real credentials was not performed.
The verified repair is the cookie transport and CSRF gate; the owner can now
reload the Tailscale login page and retry their normal sign-in.

## Evidence

`/home/iamnaym0ri/rora-maintenance/2026-11-10-local-csrf/`

Contains `before.json` and `after.json` for the original WSL probes,
`windows-host-verification.json` for the corrected Windows address,
`freeze-check.log`, `freeze-gate.log` and `final-checks.json`.
Browser evidence records cookie attributes and response
codes without recording cookie/token values or user credentials.
