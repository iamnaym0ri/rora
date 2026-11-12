# App sign-in (Google, Discord, Apple) in production — 11 November 2026

**Release:** API-only release **2.2.13b** (not 2.2.14, which is the phone release). The API's own lineage runs 2.2.13 → 2.2.13a (PhotoDNA) → 2.2.13b.
**Release head R″:** `9e707361293310f0a82b701fc6a26deebe3d3fb3` on `server/platform-sweep-2213b-r`.
**Built from:** the live prod-pin R′ `e1b2692e` (2.2.13a). The change is commit `d3baa3d5`, followed by a merge of `main` `5ea3dced` (the 2.2.14 client and its freeze reference).
**Work folder:** `/home/iamnaym0ri/rora-photodna-2213a/` (clone `wt/`).

## Status

| Item | State |
|---|---|
| Server change (production mode, consumers, rationale) | **Done.** No app or phone-website byte changed |
| Tests | **13/13 new, all RED on R′ and GREEN on R″.** The mobile `node:test` suites pass unchanged: 37/37 on a real Redis |
| Freeze, legal, secrets | `phone:freeze-check` **PASS** against `release/2.2.14`, `phone:freeze-gate` **PASS**, legal integrity **PASS** (357), secret scan **PASS** |
| Hosted CI on R″ | **10/10 green** |
| Deploy and variables | **Applied 12 Nov:** R″ live, and the owner's Apply switched app sign-in on at 01:26:10Z (receipt below). Awaiting the owner's phone test |

## The problem, confirmed

- **Live:** `GET /rora/main/mobile-trial/attempt` answers **404** (`evidence/live-attempt-before.txt`). An empty POST to `/mobile-trial/cancel` with a valid CSRF token answers **404** too (`evidence/probe-before.json`). The router's gate is `null` in production.
- **Why:** `mobileTrialConfig()` resolves only on a development or staging tier, with a non-production API origin. So the shipped apps' sign-in (`startMobileOAuth`, which first POSTs `/mobile-trial/attempt`) has never worked against production.

## What changed (server only; 3 files)

### `backend-logic/mobileArch/trialConfig.js`

`mobileTrialConfig()` (the development trial) is **unchanged, byte for byte**. Added next to it:

- **`mobileProductionHandoffConfig(env)`**, off unless both variables are set:
  - `RORA_MOBILE_HANDOFF_ENABLED=1`
  - `RORA_MOBILE_HANDOFF_API_ORIGIN=https://api.rorasocial.com`

  It resolves only when **all** of these hold:
  - the origin is exactly `https://api.rorasocial.com`, with no port, path, query, fragment or credentials;
  - **it is the API's own public origin:** every configured `GOOGLE_CALLBACK_URL`, `DISCORD_CALLBACK_URL` and `APPLE_CALLBACK_URL` is on it. The browser leg's session cookie is set at `/auth/<provider>/start` and must return to the provider callback on the same origin. At least one callback must be configured;
  - the development trial is **not** also enabled (the two are exclusive);
  - `REDIS_URL` is set (no memory fallback).

  The callback is **fixed** at `roratrial://oauth/return`, a constant, not a variable.
- **`mobileHandoffConfig(env)`** returns the trial (mode `trial`) or the production mode (mode `production`), never both. It returns `null` when neither is on. A misconfiguration throws, and every consumer treats that as closed.

### `backend-logic/mobileArch/mobileTrial.js`: every consumer

| Consumer | Production mode |
|---|---|
| Router gate (`/mobile-trial/*`) and `dependencies()` | Use `mobileHandoffConfig()`. Off: 404, exactly as today. Misconfigured: 503 `mobile_trial_unavailable` (closed). **Rate limit unchanged** (`mobile-trial:<ip>`, 20 per 300 s) |
| `/attempt`, `/redeem`, `/cancel` | Unchanged code, now reachable in production mode |
| `prepareMobileTrialOAuth` (the `mobile_attempt` handling on `/auth/<provider>/start`) and `captureMobileTrialCallback` (the callback wrapper) | Unchanged code. Both go through `ready()`, which reads the config, so `callbackUrl()` uses the fixed callback and `pendingSignupToken()` uses the production API origin |
| `/push-proof/register`, `/push-proof/remove` | **Trial only** (`trialOnly`): **404 in production mode**. They are the development notification proof; the app gates them on `VITE_MOBILE_PUSH_PROOF` |
| `authOnboardingService.handleOAuthCallback` (the link fork on `req.mobileTrialContext`) | Doesn't read the config. Unchanged |

### `webViewOrigins.js` and `server.js`: no change

- `trialWebViewOrigins()` still reads only `mobileTrialConfig()`. Production mode never resolves that, and is refused when combined with the trial. So **production mode adds no CORS origin**: the apps keep entering through the operator's `RORA_NATIVE_APP_ORIGINS`, which is already set.
- `server.js` consumes the handoff in exactly one place: the boot-time CORS list (`webViewAllowedOrigins()`), which is therefore unchanged.
- There is no boot crash path: a misconfigured flag keeps the handoff closed (503) and changes nothing else.

**Proven by tests** (below). `webViewAllowedOrigins(production mode)` equals the list with the flag off, which equals `configuredNativeOrigins()`. It is `[]` when `RORA_NATIVE_APP_ORIGINS` is empty.

## Security rationale (also in `trialConfig.js`)

This is a private-use URI scheme with PKCE and session binding (RFC 8252 §7.1, §8.1). All of it is checked in the existing handoff, which this release reuses unchanged:

- **PKCE S256.** The app sends only `challenge = BASE64URL(SHA-256(verifier))`, with a 256-bit verifier (`mobileOAuth.js`). `handoffStore.redeem` compares `digest(verifier)` with the stored challenge, timing-safe.
- **state.** 256 bits, returned in the callback, checked by the app and compared again (timing-safe) at redemption.
- **The attempt is bound to the app's session.** The attempt record holds `digest(app session id)`, and the app session holds the attempt id. Redemption requires both, plus the verifier, the state and the one-time code, which lives 120 s. Any failed check refuses without consuming the attempt; a success consumes it with compare-and-swap.
- **Android interception.** An app that intercepts the `roratrial://` redirect gets attempt, state and code. It can't redeem them: it has neither the Rora WebView's session cookie nor the verifier. **Tested:** without a session, with a random verifier, from another app session **even holding the real verifier**, and from the right session without the verifier. All are refused, and the genuine redemption still succeeds once.
- **iOS.** `ASWebAuthenticationSession` (`SceneDelegate.swift`, `callbackURLScheme: "roratrial"`, ephemeral) delivers the callback only to the session that asked.
- **The browser leg is bound as well.** `begin()` records the browser session, `complete()` requires the same one, an attempt can finish only as the outcome its intent asked for, and every transition is single use.
- **No shortfall found** against the brief's points, so nothing needed fixing.
- **Residual risk (disclosed; inherent to every private-use scheme).** A user would have to be tricked into opening a link to an attempt an attacker created, on a device that also runs a malicious app claiming `roratrial://`. That app would then receive a code the attacker could redeem with their own session and verifier. A claimed `https` redirect (App Links / Universal Links) removes this, but it needs an app change. The 5-minute attempt TTL, the provider's own consent screen and the single-use code narrow it.

## The browser leg per provider in production (from code and live config)

| Provider | Start (browser) | Callback (to the API) | Return to the app |
|---|---|---|---|
| Google | `GET /rora/main/auth/google/start?intent=…&mobile_attempt=…` in a Custom Tab (Android) or `ASWebAuthenticationSession` (iOS). Google allows both; neither is an embedded WebView | `GET https://api.rorasocial.com/rora/main/auth/google/callback` (top-level navigation; the browser-leg cookie is sent) | `302 roratrial://oauth/return?attempt&state&code` |
| Discord | same shape | `GET https://api.rorasocial.com/rora/main/auth/discord/callback` | `302 roratrial://…` |
| Apple | same shape | **`form_post`**: a cross-site `POST https://api.rorasocial.com/rora/main/auth/apple/callback`. The session cookie is `SameSite=None; Secure` in production (`server.js` session config), so it is sent | `303 roratrial://…` (`seeOtherRedirects` is installed before the capture wrapper) |

**Live, read-only** (`evidence/provider-redirects.txt`): the public web start routes redirect to `accounts.google.com`, `discord.com` and `appleid.apple.com` (Apple with `response_mode=form_post`). The `redirect_uri` values are `https://api.rorasocial.com/rora/main/auth/{google,discord,apple}/callback`, so production mode resolves with today's values (`evidence/envnames-before.json`: all three set, plus `REDIS_URL`, `RORA_NATIVE_APP_ORIGINS` and `OAUTH_REDIRECT_COMPLETE_URL`).

**Provider consoles: no change needed.** The browser leg returns to exactly the redirect URIs the website already uses. The `roratrial://` redirect is issued by the API after the callback, so no provider ever sees it.

## Tests

**New:** `backend-logic/tests/mobileHandoffProduction.test.mjs` (vitest, so it runs in CI's whole backend suite). It drives the real router and the real start and callback wrappers on the real handoff store. Redis is an in-memory stand-in that emulates the store's compare-and-swap script exactly. It uses `express-session`, and two cookie jars: the app's and the system browser's. The provider callback is mocked to set the same session markers the real `handleOAuthCallback` sets.

| Test | R′ `e1b2692e` | R″ |
|---|---|---|
| Off by default (flag unset, wrong value): `null`; the trial never resolves on production values | RED | GREEN |
| Production on: exact config; the callback is not configurable | RED | GREEN |
| Refused: 10 bad origins, a callback off-origin (Google, Apple), no callbacks, no Redis, both modes | RED | GREEN |
| The trial is unchanged (exact result; the existing refusals) | RED | GREEN |
| **No CORS widening** | RED* | GREEN |
| Router: 404 when off; reachable in production; push-proof 404; misconfigured 503 | RED | GREEN |
| **E2E login** with Google, Discord and Apple (`form_post`): attempt → start → callback → `roratrial://` → redeem; intercepted codes refused (4 ways), single use | RED | GREEN |
| **E2E signup:** unscreened refused; screened → pending-signup token, no session, bound to the app's own eligibility | RED | GREEN |
| **E2E link** with Google and Apple: refused signed out; the identity attaches only to the signed-in app account | RED | GREEN |
| Provider failure → `error=mobile_browser_step_required`, nothing redeemable | RED | GREEN |

\* RED only because the test calls the new `mobileHandoffConfig()`. Its CORS assertions are about the unchanged `webViewOrigins.js`.

**Results:**
- On R′: 13 failed (`evidence/oauth-red-on-Rprime.txt`).
- On R″: 13 passed (`evidence/green-on-head.txt`).
- Existing, unchanged: `backend-logic/mobileArch/tests/*.test.mjs` **37/37** with `RORA_TRIAL_TEST_REDIS_URL` on a throwaway `redis:7.4.7-alpine` container, 0 skipped (`evidence/oauth-mobilearch-suites.txt`). That covers the store's real Lua CAS, the trial refusals, the WebView origins and the 2FA, signup and link handoffs.

## CI and checks on R″

| Check | Result |
|---|---|
| `phone:freeze-check` | **PASS** against `release/2.2.14` (`7a271b77`): app 152 files `0fc8d6ecc29ef6d6`, web-phone 192 files `b8022027a76cfd9c`; native shells and locked dependencies unchanged |
| `phone:freeze-gate` | **PASS** |
| Legal integrity | **PASS**, 357 bindings, `activationAllowed=false`. No bound file changed (`trialConfig.js`, `mobileTrial.js` and `webViewOrigins.js` are unbound) |
| Secret scan | **PASS** |
| Hosted CI (10 required jobs) | **PASS, 10/10 on exact R″** (`rel.mjs ci`, gate ok): Rora Baseline Checks 43122142374, Secret Scan 43122142369, Rora Backend Suites 43122142561, whole backend vitest included (`evidence/ci.json`) |

## The grant (for the owner, in order; nothing here has run)

Orchestration from rora-Server as before, with the owner present. No SQL is needed.

**P0, read-only:**
- origin `server/platform-sweep-2213b-r` contains R″; `origin/prod-pin` = R′ `e1b2692e`.
- `node infra/release/rel.mjs ci 9e707361293310f0a82b701fc6a26deebe3d3fb3`: 10/10.
- `RAIL_TOKEN=cli node infra/release/rel.mjs rail`: 1 trigger. The **active API deployment on R′** is the prior and the code rollback target: `39ffb312` unless the PhotoDNA variable Apply has replaced it. Record the fingerprint.
- `rel.mjs envnames RORA_MOBILE_HANDOFF_ENABLED RORA_MOBILE_HANDOFF_API_ORIGIN RORA_MOBILE_TRIAL_ENABLED`: all false.
- `node tools/handoff-probe.mjs`: cancel 404, push-proof 404.

**1. Deploy R″.**
- `RAIL_TOKEN=cli node infra/release/rel.mjs deploy 9e707361293310f0a82b701fc6a26deebe3d3fb3 <P0 prior id> e1b2692e9d918f646bf7556a4de80cdb9f6e73ba`
- Expect SUCCESS, `/health` ok on R″, variables unchanged.
- **The probe still answers 404/404.** With the flag unset, production behaves exactly as today.

**2. prod-pin.** After a printed `fast-forward ok` (R′ is an ancestor of R″), make one non-forced push `e1b2692e..9e707361 → prod-pin`. Observe Railway's pin build.

**3. The variables: ONE Apply by the owner, never Deploy** (the dashboard Deploy builds `main`).

| Variable | Value |
|---|---|
| `RORA_MOBILE_HANDOFF_ENABLED` | `1` |
| `RORA_MOBILE_HANDOFF_API_ORIGIN` | `https://api.rorasocial.com` |

- Nothing else. Don't set `RORA_MOBILE_TRIAL_ENABLED`; with it, production mode is refused.
- The PhotoDNA variables are a separate decision. They may share this Apply only if the owner wants both at once.

**4. Check:**
- `envnames`: both true. One new SUCCESS deployment on R″. `/health` ok.
- `handoff-probe.mjs`: **cancel 400 `mobile_attempt_invalid`** (the handoff is reachable and refuses the empty request; nothing is read or written), **push-proof 404**.
- **CORS unchanged:** the deployment log's `Allowed origins` line equals the one before (`rel.mjs logs <deployment> "Allowed origins"`).
- A 503 instead means misconfigured and closed: go to rollback.

**5. The owner's test on the phones** (no agent signs in):
1. On the A16 and the iPhone, both signed out, tap Continue with Google. The browser opens, you pick the account, and Rora comes back signed in. Repeat with Discord, and with Apple (on the iPhone at least).
2. Sign up with a new provider account. The app reaches the complete-profile step.
3. While signed in, use Settings → Connect a provider. It shows connected.

Both installed 2.2.13 and 2.2.14 apps carry this flow unchanged.

**Rollback:**
1. **Remove the two variables (one Apply).** The handoff answers 404 again and every app sign-in button behaves as before. Nothing else changes.
2. Code (only if needed): guarded rollback to the P0 prior deployment on R′. Then reconcile prod-pin under the owner. Never `446995f5`, `79b56524` or `4d2327da`.

## Application receipt (owner: "run 2.2.13b P0–2", then the owner's Apply; 12 Nov)

| Step | Result |
|---|---|
| P0 | R″ is on its branch, and R′ is an ancestor (prod-pin can fast-forward). CI 10/10 on R″. One trigger. Prior: **`f3578104`** (R′ with PhotoDNA on), SUCCESS, canRollback. Fingerprint `ff7a33c7…`. Handoff names false, nothing staged. Health ok, PhotoDNA ready, 0 holds. Probe 404/404. CORS baseline: the 3 website hosts and `capacitor://localhost`, `https://localhost` allowed; `http://localhost(:5173)`, `ionic://localhost`, `null` and a foreign https origin refused (`tools/cors-check.sh`) |
| 1. Deploy | `rel.mjs deploy` triggered **`71db99f8-7de6-4025-811a-8b578db3aeee`** on R″ (00:40:10Z). The guard's watch stopped at 00:56Z when the Railway CLI token expired mid-build (`Not Authorized`; nothing was re-triggered). The build then finished: **SUCCESS by 00:58:54Z**, `/health` ok on R″, PhotoDNA reloaded and **ready**, 0 holds. Fingerprint unchanged; `f3578104` retired, canRollback. Push dispatcher and worker unchanged. **Off by default, live:** probe 404/404, CORS identical to the baseline, PhotoDNA notice still served |
| 2. prod-pin | `fast-forward ok`, then a non-forced push `e1b2692e..9e707361 → prod-pin` (00:59:26Z). Railway started a pin build `3c7254d7` on the same commit with the same variables; it was left alone, and by 01:04Z it was gone (`71db99f8` again the only and latest deployment). The owner was asked to wait until then, so that build could not land after the variable Apply |
| 3. Apply (owner, staged-changes Apply, no Deploy) | `RORA_MOBILE_HANDOFF_ENABLED`, `RORA_MOBILE_HANDOFF_API_ORIGIN` → **`c4e06c87`** on R″, BUILDING from about 01:06Z, **SUCCESS by 01:26:10Z** (about 20 min, Railway-side). Fingerprint `ff7a33c7…` → `64a7b117…` |
| 4. Check | Both names true; the trial flag false; nothing staged. **Probe: cancel 400 `mobile_attempt_invalid` (the handoff is reachable), push-proof 404 (stays closed).** **CORS identical to the baseline:** production mode added no origin. PhotoDNA ready, 0 holds, notice served. `GET /mobile-trial/attempt` still 404, which is correct: the route is POST-only |

**Switch-on time:** 2026-11-12T01:26:10Z.

**Live:** `c4e06c87` (R″ `9e707361`, PhotoDNA on, app handoff on). prod-pin = R″.

**Rollback:**
1. Remove the two variables in one Apply: sign-in is off again, exactly as before.
2. Code: `71db99f8` (R″, handoff off), then `f3578104` (R′, PhotoDNA on), both canRollback.

**Next (owner): the phone test.**

## Not performed

- Before the owner's go: no deploy, prod-pin move or variable change. After it, only grant steps 1–2 (a guarded deploy and a fast-forward prod-pin), as recorded. No SQL, no sign-in, no provider console change; the variables were set by the owner.
- No app or phone-website byte changed.
- Production reads were public only: `/mobile-trial/attempt` (404); three web start redirects, of which only the `redirect_uri` origin and path were recorded; a CSRF-protected probe that answers 404 and changes nothing; and variable names via `rel.mjs envnames` (names only).
- No secret, user id or username printed.
- No `docs/parking*` opened.
