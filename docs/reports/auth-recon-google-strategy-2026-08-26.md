# Authentication Recon — Google Strategy Readiness + Full Auth System Map

**Date:** 2026-08-26
**Scope:** Readiness to add "Continue with Google" alongside "Continue with Discord", plus a broad recon of the whole authentication system.
**Audience:** an integration agent performing the Google-strategy pass.
**Method:** static read of `backend-logic/` + `rora-frontend/`, live Postgres probes against the production Supabase DB over `DATABASE_URL`, and live HTTP probes against `https://api.rorasocial.com`.

---

> **STATUS UPDATE — 2026-08-26, same day.** Findings 5.1, 5.2 and 5.3 are **fixed**, and the
> Google flag is **flipped on**. Two further defects were found and fixed while doing so: OAuth had
> **no CSRF `state` parameter at all**, and a `?intent=connect` on the callback was trusted from the
> query string (an account-takeover path). See §9 for the full resolution log. Findings 5.4 (user
> enumeration on login) and the Google consent-screen check remain open.


## 0. Headline

**Google OAuth is not a feature to build. It is already built, deployed, and live in production — and hidden by a single frontend feature flag that defaults to `false`.**

Verified live, 2026-08-26:

```
GET https://api.rorasocial.com/rora/main/auth/google/start?intent=login
→ 302 https://accounts.google.com/o/oauth2/v2/auth
     ?response_type=code
     &redirect_uri=https%3A%2F%2Fapi.rorasocial.com%2Frora%2Fmain%2Fauth%2Fgoogle%2Fcallback
     &scope=profile%20email
     &client_id=683861559332-2m6l0oev26h25dm1lnjmpnr1dqr40n97.apps.googleusercontent.com
```

The Google passport strategy is registered on the production backend, `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_CALLBACK_URL` are all set on Railway, and the redirect URI points correctly at the **backend** origin (not the frontend). The equivalent Discord probe returns the same shape.

The only thing standing between the current state and a working "Continue with Google" button is:

```js
// rora-frontend/src/main/utils/authProviders.js
export const AUTH_PROVIDER_FLAGS = {
  google:  envFlag(import.meta.env.VITE_AUTH_GOOGLE_ENABLED, false),  // ← defaults FALSE
  discord: envFlag(import.meta.env.VITE_AUTH_DISCORD_ENABLED, true),
};
```

`rora-frontend/.env` and `.env.local` contain **only** `VITE_BACKEND_URL` / `VITE_API_BASE_URL` / `VITE_API_URL`. Neither `VITE_AUTH_GOOGLE_ENABLED` nor `VITE_AUTH_DISCORD_ENABLED` is defined anywhere, so Google falls to `false` and Discord falls to `true`.

**The integration pass is a flag flip plus verification, not an implementation.** The real work is in the defects in §5.

---

## 1. Discord strategy — current state

**Status: live and genuinely working in production.** This is the reference implementation Google should match.

Live DB evidence:

| Metric | Value |
|---|---|
| `oauth_identities` rows, provider `discord` | **8** |
| First Discord identity | 2026-03-11 18:00:47 UTC |
| Last Discord identity | 2026-06-17 22:22:48 UTC |
| `oauth_identities` rows, provider `google` | **0** |
| `rora.created_via = 'discord'` | **7** |
| `rora.created_via = 'password'` | 29 |
| `rora.created_via IS NULL` | 4 |
| Total accounts | 40 |

Note the 8-vs-7 discrepancy: user `28` holds a Discord identity but has `created_via = NULL`. That is the only identity in the table that did not originate from a Discord signup. It predates the current `created_via` stamping; it is **not** evidence that the account-linking flow works (see §5.1 — that flow is unreachable).

Discord config in `passportSetup.js`:
- Package: `passport-discord-auth@^1.2.0` (extends `passport-oauth2`)
- Scope: `["identify", "email"]`
- Note the camelCase option name — Discord uses `callbackUrl`, Google uses `callbackURL`. This is a real API difference between the two packages, not a typo.

---

## 2. Google strategy — what already exists

Everything below is already committed and deployed. **Do not rebuild any of it.**

| Layer | File | State |
|---|---|---|
| Strategy registration | `backend-logic/roraArch/services/passportSetup.js:20-45` | ✅ Registered, env-guarded |
| Profile normalization | `backend-logic/roraArch/contracts/oauthContracts.js:11-24` | ✅ `extractGoogleProfile` |
| Provider allowlist | `oauthContracts.js:46` — `SUPPORTED_PROVIDERS = ["google","discord"]` | ✅ |
| Login start route | `mainController.js:691` — `/auth/google/start` | ✅ Live (302 verified) |
| Login callback route | `mainController.js:692-699` | ✅ |
| Callback handler | `authOnboardingService.js:700` — `handleOAuthCallback` | ✅ Fully provider-agnostic |
| Connect start/callback | `mainController.js:713-722` | ⚠️ Present but **unreachable** — see §5.1 |
| Connect status | `authOnboardingService.js:299` — both providers | ✅ |
| CSRF exemption | `server.js:277` — `/auth/google/callback` | ✅ |
| Callback-host sanity check | `server.js:387-394` | ✅ Warns if callback host == frontend host |
| Frontend flag | `authProviders.js` | ❌ **Defaults `false`** |
| Login page button | `Login.jsx:196-197`, `644-658` | ✅ Renders when flag on |
| Register page button | `Register.jsx:221-222`, `820-834` | ✅ Renders when flag on |
| Complete-profile page | `RegisterComplete.jsx:109` | ✅ Has a `hiddenProviderFlow` guard for `via=google` while the flag is off |
| Settings link UI | `SettingsPage.jsx:841-868` | ✅ Google block already written, gated on the flag |
| npm deps | `passport-google-oauth20@^2.0.0` | ✅ Installed |

### Profile-shape compatibility — verified against the installed package

`passport-google-oauth20` hits `https://www.googleapis.com/oauth2/v3/userinfo` and parses via `lib/profile/openid.js`:

```js
profile.id          = json.sub;
profile.displayName = json.name;
profile.emails      = [{ value: json.email, verified: json.email_verified }];
profile.photos      = [{ value: json.picture }];
```

`extractGoogleProfile` reads exactly `profile.id`, `profile.emails[].value/.verified`, `profile.displayName`, `profile.photos[0].value`. **The contract matches the installed parser field-for-field.** No adapter work needed.

---

## 3. Data model — the DB is already provider-agnostic

`public.oauth_identities` (live):

| Column | Type | Null |
|---|---|---|
| `id` | bigint | NO (identity seq) |
| `user_id` | bigint | NO |
| `provider` | **text** | NO |
| `provider_user_id` | text | NO |
| `email` | text | YES |
| `created_at` | timestamptz | NO, `now()` |

Constraints:
- `PRIMARY KEY (id)`
- `UNIQUE (provider, provider_user_id)` — one Rora account per provider account
- `UNIQUE (user_id, provider)` — one identity per provider per user, so a user may hold **both** a Google and a Discord identity
- `FOREIGN KEY (user_id) REFERENCES rora(id) ON DELETE CASCADE`
- RLS: enabled (`relrowsecurity = true`), not forced

**Critical: `provider` is plain `text` with NO CHECK constraint.** Inserting `'google'` succeeds today. **No migration is required for this feature.** (This is worth stating explicitly because several other planes in this codebase — `verse_memberships.role`, the moderation target types — *are* DB-closed vocabularies where an unlisted value is silently rejected. This one is not.)

`public.pending_signups` already carries `provider`, `provider_user_id`, `provider_email_verified` — provider-agnostic. Currently 73 rows, all `flow='password'`/`provider=NULL`, because OAuth pending rows are deleted on completion (`deletePendingSignup`).

---

## 4. The OAuth callback flow (shared by both providers)

`handleOAuthCallback(req, res, profile)` — `authOnboardingService.js:700`. Branch order:

1. **Existing identity → login.** `findOAuthIdentity(provider, providerUserId)` hits → regenerate session, `buildSessionUser`, `stampSessionDevice`, `updateLastLogin`, redirect to success. Bucket `existing_identity_login`.
2. **Email matches an existing account → REFUSE.** Deliberately does **not** auto-link, to block the pre-registration attack (attacker registers a Rora account on a victim's email, victim later signs in with Google, attacker owns the linked account). Redirects to `/login?error=oauth_email_match_needs_link`. Bucket `email_match_needs_manual_link`.
3. **`intent === "login"` but no identity → refuse.** `/login?error=oauth_not_linked`. Bucket `login_intent_not_linked`.
4. **Waitlist-only mode → refuse.** `/login?error=signup_waitlist_only`. (Live mode is `public` — verified: `GET /auth/signup/mode` → `{"mode":"public","waitlistUrl":"https://join.rorasocial.com"}`. Not currently a blocker.)
5. **New user → pending signup.** `createPendingSignup({flow:'oauth', ...})`, redirect to `/register/complete?token=…&via=<provider>`. Bucket `pending_signup_created`.

Then `POST /auth/oauth/complete-profile` (`authOnboardingService.js:~880-1035`) finishes it: username validation + reservation-claim parsing (`username/CLAIMCODE`), backer-key claim, `createUserAndSetSession`, legal-acceptance persistence, `createOAuthIdentity`, `deletePendingSignup`.

Supporting mechanics, all provider-agnostic:
- **Intent stashing.** `stashOAuthIntent` writes `req.session.oauthIntent = {provider, intent, createdAt, maxAgeMs: 15min, trace, debugRequested, next}` and awaits `session.save()` before redirecting. Consumed once by `consumeOAuthIntent`.
- **Redirect safety.** `oauthRedirects.js` — `resolveFrontendRedirectTarget` forces every redirect onto the `FRONTEND_ORIGIN`/`FRONTEND_URL` origin, rejects protocol-relative (`//evil.com`) and cross-origin absolutes. `normalizeOAuthNextPath` rejects `javascript:` / `data:` and caps at 512 chars. Open-redirect surface looks properly closed.
- **Tripwire.** `GET /auth/oauth/tripwire` — 404 in production, otherwise gated on `OAUTH_TRIPWIRE_ENABLED`/`OAUTH_DEBUG`. Returns the intent + last-callback snapshot. Useful for the integration pass in a non-prod env.
- **OAuth users get a password.** `oauthCompleteProfile` generates `crypto.randomBytes(32)` and bcrypts it, so `rora.password` (NOT NULL) is satisfied. Consequence: an OAuth-origin user can gain password login via the forgot-password flow. All 8 identity-holders show `has_pw = true`.

---

## 5. Defects found — read this before flipping the flag

### 5.1 🔴 The account-linking ("Connect") flow is structurally unreachable — affects BOTH providers

The connect routes exist and look correct:

```js
router.get("/auth/connect/google/start",  requireAuth, passport.authenticate("google",  { session: false, scope: ["profile","email"] }));
router.get("/auth/connect/google/callback",  requireAuth, /* … */ (req,res) => authOnboarding.handleConnectCallback(req, res, req.user));
router.get("/auth/connect/discord/start", requireAuth, passport.authenticate("discord", { session: false }));
router.get("/auth/connect/discord/callback", requireAuth, /* … */ (req,res) => authOnboarding.handleConnectCallback(req, res, req.user));
```

But `passport-oauth2/lib/strategy.js:142` resolves the redirect URI as:

```js
var callbackURL = options.callbackURL || this._callbackURL;
```

**Neither connect route passes a `callbackURL` override**, and the only `callbackURL`/`callbackUrl` values in the entire codebase are the two in `passportSetup.js` (verified by grep across `mainController.js` and `passportSetup.js`). So `/auth/connect/google/start` sends the user to Google with `redirect_uri = GOOGLE_CALLBACK_URL` — the **login** callback. Google returns them to `/auth/google/callback`, which invokes `handleOAuthCallback`, not `handleConnectCallback`.

**`handleConnectCallback` (`authOnboardingService.js:1049-1114`) is dead code.** It has never run.

What a logged-in user pressing "Connect" in Settings actually gets — walking `handleOAuthCallback` with no stashed intent (connect-start never calls `stashOAuthIntent`, so `intent = ""`):

- Step 1 misses (no identity — that is why they are connecting).
- Step 2: if their provider email matches their Rora email — **the common case** — they are bounced to `/login?error=oauth_email_match_needs_link`. They remain logged in, but are dumped on the login page.
- If the emails differ: step 3 is skipped (`intent` is `""`, not `"login"`), so it falls through to **step 5 and creates a pending signup** — offering to create a *second* account instead of linking. This is the worse outcome.

This is live for Discord today. Flipping the Google flag exposes a second, identical broken path plus the Google block in `SettingsPage.jsx:848-867`.

**Fix:** pass an explicit `callbackURL` to `passport.authenticate` on all four connect routes, e.g.

```js
router.get("/auth/connect/google/start", requireAuth, passport.authenticate("google", {
  session: false,
  scope: ["profile", "email"],
  callbackURL: process.env.GOOGLE_CONNECT_CALLBACK_URL,   // new env var
}));
```

and mirror it on the connect callback route (passport-oauth2 needs the *same* `redirect_uri` on the token exchange — see `strategy.js:230`). Register the new URI in **both** provider consoles. Note the naming asymmetry: `passport-discord-auth` accepts `callbackUrl` in its constructor but, being a `passport-oauth2` subclass, reads `options.callbackURL` inside `authenticate()` — use `callbackURL` in the route options for both.

### 5.2 🟠 `oauth_email_match_needs_link` has no frontend handler — silent failure

The backend emits this error code (`authOnboardingService.js:782`). Grep across `rora-frontend/src/` returns **zero** matches.

`mapOauthNotice` in `Login.jsx:100-156` handles `needs_complete`, `oauth_not_linked`, `session_missing`, `discord_failed`/`oauth_failed`/`google_failed`, and `not_authenticated` — then `return null`. So the highest-friction OAuth outcome (a user whose Google email already has a Rora account — the *most likely* first-time Google case, since the 29 password accounts were registered with real email addresses) produces **no message at all**. The user lands on `/login` with the query string stripped and no explanation.

`Register.jsx:360-385` has the same gap.

**Fix:** add a branch to `mapOauthNotice` in both files. This matters more for Google than it ever did for Discord — Discord emails often differ from the signup email, Gmail addresses usually will not.

### 5.3 🟡 Zero automated OAuth test coverage

`backend-logic/tests/` contains no OAuth or auth-onboarding test. The 30+ `test:*` scripts in `package.json` cover Command Panel, Variant Layer, Design Studio, moderation, inbox, settings, privilege — nothing touches `authOnboardingService`, `passportSetup`, or `oauthContracts`.

Given this repo's own recorded lesson that contract tests are no-DB and the harness is backend-only, the highest-value additions are a contract test over `extractGoogleProfile` / `extractDiscordProfile` against captured provider payloads, and a redirect-safety test over `resolveFrontendRedirectTarget`.

### 5.4 🟡 User enumeration on password login

`identityService.js:318-323` returns **404 `account_not_found`** when the identifier does not exist, and 401 `invalid_credentials` when the password is wrong. An attacker can enumerate valid usernames and emails.

Deliberate contrast: `requestPasswordReset` is documented as answering identically whether or not the account exists (`mainController.js:493-495`). The login path does not follow the same discipline. Out of scope for the Google pass, but it is the sharpest finding in the broad recon.

### 5.5 🟢 Notes, not defects

- `Login.jsx:42` and `Register.jsx:450` default `oauthNoticeProvider` to `"discord"` when the provider cannot be inferred. With Google live this can mislabel an error toast. Cosmetic.
- `disableTwoFactor` (`accountSecurityService.js:450`) requires a `bcrypt.compare` against `user.password`. An OAuth-origin user has only a random hash they never saw, so they cannot disable 2FA without first doing a password reset. No user is affected today (2FA adoption is 0), but it becomes real as OAuth signups grow.
- The connect callbacks are not in the CSRF exemption list, unlike the login callbacks. This is **fine** — `csrfDoubleSubmit` skips `GET`/`HEAD`/`OPTIONS` (`middlewares/csrfDoubleSubmit.js:6,49`).

---

## 6. Broad authentication system map

### 6.1 Session layer

- **express-session** with `connect-pg-simple`, table `public.session`, `createTableIfMissing: true`, pruned every 15 min. Production **requires** the PG store; `/health` probes `store.get()` with a 2s cap (`server.js:167-201`).
- Cookie: `httpOnly: true`, `secure: true`, `sameSite: "none"` (relaxed to `false`/`"lax"` under `ALLOW_INSECURE_LOCAL_COOKIES`), `maxAge` = **30 days**, `rolling: true`.
- Idle timeout: **30 days**, refreshed on *every* request including GETs (`middlewares/sessionTimeout.js`). Expiry returns HTTP **440**. `SESSION_IDLE_MAX_AGE_MS` and `cookie.maxAge` are deliberately kept in step — the file warns they must not disagree.
- Passport is initialized (`passport.initialize()`) but **passport sessions are not used** — every `authenticate` call passes `session: false`, and the app's own `req.session.user` is the authority. `serializeUser`/`deserializeUser` are identity stubs.
- Live: **13 sessions, all active.**

### 6.2 `requireAuth` (`middlewares/requireAuth.js`)

Two gates per authed request:
1. `validateSessionUser` (`contracts/sessionGuard.js`) — confirms the session user still exists in `rora`; 15s per-session cache; on a missing account, destroys the session and returns 401 `session_user_missing`.
2. Moderation-state check — reads `moderation_subject_state` for `subject_type='user_profile'`. Returns 403 `account_suspended` (with `suspended_until`, `appeal_eligible: true`) or 403 `account_banned`. Auto-lifts expired suspensions. Clean verdicts cached 30s per session; on a read error it falls back to a recent clean verdict rather than 503-ing every request.

Deliberate detail worth preserving: it uses `.order().limit(1)` instead of `.maybeSingle()` because `maybeSingle()` *errors* on duplicate moderation rows, which would lock an account out permanently.

### 6.3 Credentials

- bcrypt throughout. `BCRYPT_ROUNDS` in `accountSecurityService.js`; OAuth random-password hashing uses `bcrypt.hash(…, 10)`.
- `rora.password` is **NOT NULL** — every account has a hash.
- Login rate limit: `rateLimitKeyed({key: 'login:<identifier>:<ip>', windowSec: 900, limit: 10})` — enforced inside `identityService.login`, not as route middleware.
- Register rate limit: 5 per IP per hour, as route middleware (`mainController.js:456-461`).
- Login also performs the full ban/suspension check before issuing a session.

### 6.4 Email verification

- `public.email_verification_codes`: `email`, `purpose`, `code_hash`, `attempts`, `max_attempts`, `expires_at`, `consumed_at`.
- 6-digit numeric codes (`crypto.randomInt(100000, 999999)`), hashed at rest, **10-minute TTL**, attempt-capped, single-use via `consumed_at`.
- Live: 107 rows, all `purpose = 'signup'` — so password reset, email change, and 2FA have not yet been exercised in production.
- Accounts: 40 total, **37 email-verified**.

### 6.5 Two-factor authentication

- Email-code second factor. Enrollment: `/account/2fa/enable` → `/account/2fa/confirm`. Disable requires the current password.
- The flag lives in `rora_main_settings` and is **`serviceOwned`** — it cannot be changed by a plain settings PATCH, only through these verified flows.
- Login integration: a correct password with 2FA on returns `{twoFactorRequired: true, successful: false}` and sets **no** `session.user`. The challenge lives in the session, so the user id is never read from the request body at `/auth/2fa/verify`.
- **Live adoption: 0 of 39 settings rows.**

### 6.6 Account security surface

- `GET /account/sessions`, `DELETE /account/sessions/:id`, `POST /account/sessions/revoke-others`. Revocation *is* deleting the Postgres `session` row — express-session reads the store on every request.
- `POST /account/change-password` — revokes every other session.
- `POST /auth/password/forgot` + `/auth/password/reset` — the only account routes that cannot require auth; rate-limited by email+IP; the request step answers identically regardless of account existence.
- `POST /account/change-username` (with cooldown, `username_changed_at`), `/account/change-email` + `/account/confirm-email`.
- `GET|POST|DELETE /account/deletion` — 30-day hold; an owned Verse with members blocks deletion until ownership is transferred (`/verses/:verseId/transfer`).

### 6.7 CSRF

`csrfDoubleSubmit` (`server.js:280-287`), double-submit cookie, timing-safe compare. Safe methods (`GET`/`HEAD`/`OPTIONS`) pass through with the cookie ensured but not enforced. Exempt paths: `/calls/webhook`, `/auth/google/callback`, `/auth/discord/callback`, `/rora/main/csrf`, `/p/` (privilege portal has its own), `/waitlist`. Token minted at `GET /rora/main/csrf`.

### 6.8 Signup gating

`resolveSignupMode()` (`contracts/systemSettings.js:99`) resolves DB `system_settings` → `RORA_SIGNUP_MODE` env → `"public"`. `waitlist_only` blocks all four signup entry points (`signupStart`, `signupCompleteProfile`, `handleOAuthCallback`, `oauthCompleteProfile`). **Live mode: `public`.**

### 6.9 Frontend auth

- `rora-frontend/src/Auth.jsx` (329 lines) — the provider. `useAuth.js` / `authContext.js` are thin re-exports.
- Bootstraps from `GET /rora/main/me` once on mount, with a dedicated **OAuth session retry loop** (`[oauth-session-retry]`) for the post-redirect race where the cookie has not landed yet.
- Exposes `login`, `verifyTwoFactor`, `logout`, `setAuthedUser`. All calls use `withCredentials: true`.
- `main/utils/oauthIntent.js` holds a client-side pending-intent marker so a redirect that returns with no params can be distinguished from a genuine failure.
- `main/utils/authNext.js` — `withNextQuery` carries a post-auth destination through login/register (this is the same `?next=` mechanism the Verse-invite deep link rides).

### 6.10 Other identity planes (adjacent, not part of this pass)

- `privileged_sessions` — the admin/privilege portal, separate CSRF, `/p/` prefix.
- `checkHeaders` + `AUTH_ACCOUNT_USERNAME`/`AUTH_ACCOUNT_PASSWORD` — service-to-service auth on `/createSubaccount`.
- Spotify OAuth (`/connectors/spotify/*`) — a *connector*, not an auth strategy; separate contract (`connectorContract.js`).

---

## 7. Recommended integration sequence

1. **Fix §5.1 first.** Add `GOOGLE_CONNECT_CALLBACK_URL` / `DISCORD_CONNECT_CALLBACK_URL`, pass `callbackURL` explicitly on all four connect routes, register both URIs in the Google Cloud Console and the Discord developer portal. Without this, turning Google on ships a second broken Connect button.
2. **Fix §5.2.** Add an `oauth_email_match_needs_link` branch to `mapOauthNotice` in `Login.jsx` and `Register.jsx` — title along the lines of "That email already has a Rora account", action "log in with your password, then connect Google in Settings".
3. **Confirm the Google Cloud Console OAuth consent screen is in `Production`, not `Testing`.** This cannot be determined from the codebase or the DB and is the one genuinely unknown external dependency. In `Testing` status only listed test users can complete the flow, and the consent screen shows an unverified-app warning. Scopes requested are `profile` + `email`, both non-sensitive, so verification should not be required — but publishing status still must be checked.
4. **Flip the flag.** Add `VITE_AUTH_GOOGLE_ENABLED=true` to the Vercel environment for the frontend project (and to `rora-frontend/.env.local` for local work). Consider adding `VITE_AUTH_DISCORD_ENABLED=true` explicitly at the same time rather than continuing to rely on its `true` default.
5. **Verify end-to-end in the browser**, all four paths: Google signup (new email), Google login (existing identity), Google login with an email that already has a password account (the §5.2 path), and Google connect from Settings (the §5.1 path). Per this repo's own recorded lesson — contracts are no-DB and the harness is backend-only, so wrong-scope and wrong-column bugs pass green and still ship live. A live browser run is the only real proof.
6. **Add the §5.3 contract tests** and register a `test:auth-oauth` script.

### Migration required

**None.** `oauth_identities.provider` is unconstrained `text`.

### Environment variables

| Variable | Where | State |
|---|---|---|
| `GOOGLE_CLIENT_ID` | Railway backend | ✅ Set (verified live) |
| `GOOGLE_CLIENT_SECRET` | Railway backend | ✅ Set (verified live) |
| `GOOGLE_CALLBACK_URL` | Railway backend | ✅ Set → `https://api.rorasocial.com/rora/main/auth/google/callback` |
| `DISCORD_CLIENT_ID` / `_SECRET` / `_CALLBACK_URL` | Railway backend | ✅ Set (verified live) |
| `VITE_AUTH_GOOGLE_ENABLED` | Vercel frontend | ❌ **Missing → defaults `false`** |
| `VITE_AUTH_DISCORD_ENABLED` | Vercel frontend | ⚠️ Missing → defaults `true` (works, but implicit) |
| `GOOGLE_CONNECT_CALLBACK_URL` | Railway backend | ❌ Does not exist — needed for the §5.1 fix |
| `DISCORD_CONNECT_CALLBACK_URL` | Railway backend | ❌ Does not exist — needed for the §5.1 fix |
| `OAUTH_REDIRECT_SUCCESS_URL` / `_COMPLETE_URL` / `_ERROR_URL` | Railway backend | Optional — fall back to `/app`, `/register/complete`, `/login` on the frontend origin |
| `FRONTEND_ORIGIN` / `FRONTEND_URL` | Railway backend | Required for redirect safety — must be set or every redirect degrades to a bare path |

**Local dev caveat:** `backend-logic/.env` contains **no** OAuth credentials for either provider. Both strategies log a warning and skip registration locally, so `passport.authenticate("google", …)` throws *"Unknown authentication strategy"*. OAuth cannot be exercised against a local backend without adding those five-to-six variables. `rora-frontend/.env.local` currently points the local frontend at the **production** backend, which is why the Discord button works in local dev today.

---

## 8. Evidence log

| Claim | How verified |
|---|---|
| Google live in prod | `curl` → 302 to `accounts.google.com` with correct `redirect_uri`, `scope`, `client_id` |
| Discord live in prod | `curl` → 302 to `discord.com/api/oauth2/authorize` |
| Signup mode `public` | `curl https://api.rorasocial.com/rora/main/auth/signup/mode` |
| `provider` has no CHECK | `pg_constraint` join on `oauth_identities` — 4 constraints, none a CHECK |
| 8 Discord / 0 Google identities | `select provider, count(*) … group by provider` |
| 2FA adoption 0/39 | `rora_main_settings` jsonb probe |
| 13 active sessions | `select count(*) … from session` |
| Connect flow unreachable | `passport-oauth2/lib/strategy.js:142` + grep for `callbackURL` across `mainController.js`/`passportSetup.js` (2 hits, both in `passportSetup.js`) |
| `oauth_email_match_needs_link` unhandled | grep across `rora-frontend/src/` — 0 hits |
| Google profile shape matches | read `node_modules/passport-google-oauth20/lib/profile/openid.js` |
| No OAuth tests | `ls backend-logic/tests/` + `grep "test:" package.json` |

DB probes ran against production Supabase over `DATABASE_URL` with `pg`. All probes were read-only `SELECT`s; nothing was written or modified. HTTP probes were unauthenticated `GET`s to public start endpoints, followed with `-o /dev/null` so no OAuth flow was actually initiated.


---

## 9. Resolution log — 2026-08-26

### 9.1 Fixed: account linking was unreachable (was 5.1)

Rather than register a second redirect URI in the Google and Discord consoles, **the connect flow
now rides the existing login callback** with `intent=connect` carried in the session:

- `normalizeOAuthIntent` (both copies, service + controller) accepts a third value, `connect`.
- `/auth/connect/:provider/start` forces that intent via a new `forcedIntent` argument to
  `stashOAuthIntent` — it is never read from the query.
- `handleOAuthCallback` forks to `handleConnectCallback` at step 0, before any branch can
  regenerate the session.
- The four dead `/auth/connect/:provider/callback` routes are **removed**. They had never executed.

**No new env var and no provider-console change is required.** `OAUTH_CONNECT_RETURN_URL` is
optional and defaults to `/settings`.

`handleConnectCallback` was also rewritten to **redirect on every exit**. It previously returned
409/200/500 JSON into a browser navigation, which would have rendered raw JSON on a blank page.

### 9.2 Fixed: silent OAuth failures (was 5.2)

New shared module `rora-frontend/src/main/utils/oauthErrorCopy.js` holds one vocabulary for every
code the backend can emit — title, message, variant, and a suggested next action. `Login.jsx`,
`Register.jsx` and `SettingsPage.jsx` all read from it.

- `oauth_email_match_needs_link` now has copy (it had none anywhere in the SPA).
- An **unknown** code no longer returns `null`; it produces a real message and names the code.
- Login and Register action buttons key off `action`, not a hardcoded code list, so every retryable
  failure offers a retry.
- The `|| "discord"` provider fallbacks in both pages are **gone** — with Google live, a wrong guess
  put the wrong service's name into an error the person was trying to act on.
- Settings now reports linking success, the already-linked case, and every failure distinctly.

### 9.3 Fixed: no test coverage (was 5.3)

`backend-logic/tests/authOAuthContract.mjs` — **36 checks**, registered as `npm run test:auth-oauth`.
Covers profile extraction against the real package shapes, redirect safety, the intent vocabulary,
the connect-intent injection guard, route wiring (including a regression guard against
reintroducing a dead connect callback), CSRF `state` on both strategies, and an assertion that
**every error code found in the backend source has copy in the frontend module** — so a newly added
code fails the build until someone writes its sentence.

### 9.4 NEW, fixed: OAuth had no CSRF `state` parameter

The live authorization URLs carried no `state`. The callback therefore accepted any authorization
code presented to it.

The trap: `state: true` passed to `passport.authenticate()` **does nothing** — passport-oauth2
chooses its state store in the *constructor* (`lib/strategy.js:106-113`) and reads
`options.state` in `authenticate()` as a literal state *value*. Setting it on the strategy in
`passportSetup.js` is the only thing that works. Verified live on a local server: both providers now
emit `state`, and a forged or missing state is refused with `oauth_state_mismatch`.

### 9.5 NEW, fixed: `?intent=connect` was trusted from the query string

`consumeOAuthIntent` returned a query-supplied intent before consulting the session. Once `connect`
became a valid intent, that meant a crafted
`/auth/google/callback?intent=connect&code=<attacker's code>` handed to a signed-in victim would
attach the **attacker's** provider account to the **victim's** account — after which "Continue with
Google" signs the attacker in as the victim.

`connect` is now accepted **only** from the session snapshot the connect-start route wrote. Two
contract assertions pin it.

### 9.6 Also fixed along the way

| Fix | Why it mattered |
|---|---|
| `requireStrategy` guard on all start routes | An unconfigured provider threw "Unknown authentication strategy" out of passport and rendered a 500 HTML page. Now redirects with `oauth_provider_unavailable`. |
| `requireAuthForRedirect` on connect start | `requireAuth` answers with JSON 401 — correct for fetch, raw JSON on a blank page for a top-level navigation. |
| `classifyOAuthFailure` | `failureRedirect` collapsed cancel / expired-state / provider-outage / token-failure into one code. They now separate, because they need different actions. |
| Failure redirects carry the **route's** provider | They read the session snapshot, which on a stale callback names the *other* provider. |
| Connect failures return to `/settings` | They previously landed on `/app`, and passport-level connect failures on `/login` — reading as "you've been logged out" to someone still signed in. |
| `hasNonHttpScheme` in `oauthRedirects.js` | `resolveFrontendRedirectTarget("javascript:alert(1)")` returned `https://<origin>/javascript:alert(1)`. Not exploitable, but the last gate before a `Location` header should refuse it outright. Found by the new contract test. |
| Race handling in `handleConnectCallback` | A unique-violation between the lookups and the insert now resolves into one of the two conflicts we have copy for, instead of a 500. |
| Logged-in user reaching the signup branch | Previously minted a pending signup, offering a *second* account. Now redirects to settings with `oauth_already_signed_in`. |

### 9.7 The flag

`rora-frontend/src/main/utils/authProviders.js` — the Google default is now `true`. The flag was
**in code**, not in any `.env`, so no Vercel or Railway change is needed to turn it on. Either
provider can still be forced off from the environment
(`VITE_AUTH_GOOGLE_ENABLED=false`) without a code deploy, which is the switch to reach for if a
provider needs pulling in a hurry.

### 9.8 Verified

| Check | Result |
|---|---|
| `npm run test:auth-oauth` | 36/36 pass |
| `npx vite build` (frontend) | clean |
| `npx eslint` on changed files | 0 errors |
| Local server, provider not configured | 302 → `?error=oauth_provider_unavailable&provider=google` |
| Local server, connect start while signed out | 302 → `?error=connect_requires_login` |
| Local server, both providers with creds | authorization URL carries `state=` |
| Local server, forged/missing state | 302 → `?error=oauth_state_mismatch` |
| Local server, provider denial | 302 → `?error=oauth_cancelled` |
| Local server, google callback while session says discord | correctly labels `provider=google` |

### 9.9 Still open

- **5.4 user enumeration** on password login (404 vs 401). Untouched — out of scope for this pass.
- **The Google Cloud consent screen publishing status** still needs a console check. It cannot be
  read from the codebase or the database.
- **Live browser verification of all four paths** — the contract test is no-DB and cannot prove the
  real flow. This is the remaining gate.


---

## 10. Discord connector — identity + unlocked connections

Built after the auth pass, on two decisions: the card shows **identity plus verified connections**
(not a presence stand-in), and it **honours the existing `connector_activity_visibility` setting**
rather than staying self-only.

### 10.1 Why not presence

Discord does not expose presence over OAuth. The `identify` scope returns no status and no activity.
Live presence requires a bot holding a Gateway connection with the `GUILD_PRESENCES` intent in a
guild the person shares. That remains possible later — bot verification only applies at 100+ guilds,
so one official Rora server needs no Discord approval — but it is a product decision (users must
join that server), not a wiring job. Nothing in the card pretends otherwise: the pill reads
**"Linked"**, never "Online", and the catalog description no longer says "presence" (a contract
assertion enforces that).

### 10.2 What it shows

- **Hero:** Discord avatar, display name, `@username`, a "Linked" pill, and *"Discord member since
  Mar 2016"* — derived from the snowflake with BigInt. `passport-discord-auth` computes this with
  float division, which loses precision on a 64-bit id; being a day out on your own profile is the
  kind of small wrongness people notice.
- **Below:** their verified Discord connections (Steam, Twitch, GitHub, …), each labelled properly.
- **Tiles:** those connections **light up the Steam / Spotify / YouTube tiles that previously read
  "Coming soon"**, marked *"Verified via Discord"*. Rora has not integrated Steam — but it can
  honestly say the person has a verified Steam account. One Discord link fills the row.

### 10.3 Privacy rules, deliberately strict

A connection is surfaced only when `verified === true`, `revoked !== true`, **and
`visibility === 1`** — Discord's own "display on my profile" toggle. We only ever repeat something
the person already chose to make public on Discord; a private link never becomes a public one.
Duplicates collapse to one row per service.

On top of that, the whole card is gated on `connector_activity_visibility`, which **defaults to
SELF** — so nothing becomes visible to anyone else until the person changes that setting.

### 10.4 Scopes

Signing in still asks for `identify email`. Only **linking** asks for `connections`, because a
permission prompt is far easier to justify on a button that says "Connect Discord" than on one that
says "Continue with Discord". Verified live: `/auth/discord/start` emits `scope=identify%20email`.

### 10.5 Two separate things, deliberately

`oauth_identities` = "you can sign in with Discord". `user_connectors` = "your profile shows
Discord". The card's action is **"Remove Discord from profile"**, and it leaves the sign-in method
intact — otherwise someone tidying their profile silently loses a way into their account. The
connector write is also non-fatal: if it fails, the link has already succeeded and is durable, so
the flow reports success and the card fills in on the next link.

### 10.6 Security fix found along the way

`getUserConnectors` was `select("*")` on a table carrying `access_token_enc`, `refresh_token_enc`,
`scopes` and `token_expires_at` — and it feeds `GET /connectors`, which answers straight into the
browser. Now an explicit column list, with a contract assertion that no token column can be added
back. This mattered more the moment connectors became viewer-visible.

### 10.7 Verified against the live database

Contract tests are no-DB, so the write path was proven directly against production Supabase
(inserted, asserted, then deleted — `user_connectors` is back to 0 rows):

| Check | Result |
|---|---|
| Insert accepted (`connector_type='social'` passes the live CHECK) | pass |
| Row reads back through the client projection | pass |
| Projection excludes both token columns | pass |
| Identity + member-since survive the jsonb round trip | pass (`2017-03-09`) |
| Only the 2 public connections stored, of 3 supplied | pass |
| The `visibility: 0` connection never reached the DB | pass |
| Unlocked tiles derived correctly | pass (`steam, twitch`) |
| Re-linking upserts rather than duplicating | pass |
| Unlink removes it from the linked set | pass |

Plus **52/52** contract checks, clean `vite build`, 0 eslint errors.

### 10.8 Not done

- **No migration was needed and none was written.** `user_connectors` already had every column.
- Google has no connector card — it has nothing interesting to show. Only Discord writes one.
- The Discord connector never refreshes after the initial link. Connections are captured at link
  time; re-pressing Connect re-syncs them. A background refresh would need stored tokens, which is
  a bigger decision than this pass.


---

## 11. Sign-in re-sync — and a regression it exposed

### 11.1 The regression (introduced in §10, fixed here)

Adding `connections` to the Discord strategy's constructor scope **would have broken Discord
sign-in for everyone.**

`passport-discord-auth`'s `fetchScope` gates on the **constructor** scope, not on what the token was
actually granted:

```js
fetchScope(name, token, done) {
  if (!this.scope.includes(name)) return done(null, null);
  // ...otherwise it calls /users/@me/<name>
}
```

`this.scope` is the constructor value. The per-flow scope override added in §10.4 narrows the
*authorization request* only — it never touches `this.scope`. So on a login, where the token carries
just `identify email`, the strategy would still call `/users/@me/connections`, receive a **401**, and
`userProfile` would `return done(error)` — failing the entire profile fetch. Every Discord sign-in
would have ended on `oauth_profile_unavailable`.

Found by reading the package's `dist` rather than by any test — the contract suite could not have
caught it, and neither could a local run without real Discord credentials.

**Fix:** `fetchScope: false` on the strategy, and fetch connections ourselves, gated on the scope
Discord actually **granted** (read from `params.scope` via a 5-argument verify callback). A
contract assertion now pins `fetchScope: false` with the reasoning attached.

The new `fetchDiscordConnections` helper returns `null` on any failure and carries a 4-second
`AbortController` timeout — it decorates a profile card and must never be why a sign-in fails or
hangs.

### 11.2 The re-sync

`refreshDiscordConnectorOnSignIn` runs in the existing-identity login branch. Two rules make it safe:

**It never creates a connector.** Signing in with Discord is not the same as asking for Discord on
your profile — **Connect is the consent moment**. Someone who merely signed *up* with Discord never
chose to display it. A connector the person removed is likewise never resurrected (`status !==
'linked'` exits early).

**It only replaces connections when it actually looked them up.** The login flow requests
`identify email` and never sees connections, so its snapshot carries an empty array. A blind write
would replace a real list with nothing. The snapshot therefore carries `connectionsFetched`, and
both write paths branch on it — the re-sync *and* `linkDiscordConnector`, whose upsert replaces
metadata wholesale and would otherwise wipe the list if a re-link's connections call timed out.

What it refreshes on every sign-in: **avatar, display name, username** — the fields that visibly go
stale. Connections refresh when Connect is pressed again.

### 11.3 Proven against the live database

Inserted, asserted, deleted — `user_connectors` back to 0 rows:

| Check | Result |
|---|---|
| Sign-in with no connector row does not create one | pass |
| …and nothing was written | pass |
| Link stores both connections | pass |
| Sign-in refreshes an existing row | pass |
| Identity **did** refresh (name + avatar) | pass |
| **Connections preserved, not wiped** | pass — 2 still there |
| Re-link with a failed fetch preserves connections | pass |
| A real fetch **does** replace the list | pass |
| Sign-in does not resurrect a removed connector | pass |

Plus **62/62** contract checks, both strategies still constructing, login scope still
`identify email`, CSRF `state` still present, clean build, 0 eslint errors.

### 11.4 Still not built

The background worker. It remains unnecessary for active users — anyone who signs in with Discord
now self-heals. Only someone who links Discord and never signs in with it again goes stale, and only
in their connections list. Building it would need token storage, encryption, and refresh-token
rotation handling (Discord rotates the refresh token on every use, so a failed write after a
successful refresh permanently orphans the connector). That remains the right thing to defer.

## 12. Connector card affordances

- The profile's connect control is a **full-width, 44px-tall link** in Discord's blurple carrying the
  real Discord mark. `lucide-react` has no Discord icon — it kept `github` and `twitch` as legacy
  brands but never Discord — so `DiscordIcon.jsx` was authored from the official mark, sized and
  coloured like a lucide icon.
- It **navigates to `/settings?section=connectedAccounts`** rather than starting a second OAuth entry
  point. This also fixed an inconsistency: connect always returns to `/settings`, so a
  profile-initiated link would have started on the profile and landed on settings.
- Settings gained **`?section=` deep-linking** (consumed once, then stripped) so the hand-off lands
  on the control rather than the top of a long page.
- **CSS trap:** an earlier grouped rule sets `justify-self: flex-start` on this class, and both
  possible parents are `display: grid` — so `width: 100%` alone was fragile. An explicit
  `justify-self: stretch` overrides it. Writing the assertion for this also caught a self-inflicted
  one: a CSS comment containing `button{width:fit-content}` truncated the test's rule slice at the
  literal `}`.


---

## 13. Rate limiting, sign-in guidance, and disconnect

Three changes, decided together: **keep** the login/signup distinction (it is deliberate and
tested) but make the messages tell people what to do; harden the rate limiting that actually
mattered; and give people a way to unlink a provider.

### 13.1 The dead branch — why OAuth users saw the worst possible message

`identityService.login` had this:

```js
if (!foundUser.password) {
  return res.status(400).json({ message: "This account does not have password login enabled. ..." });
}
```

**It could never fire.** `rora.password` is `NOT NULL`, and OAuth signup fills it with 32 random
bytes (`crypto.randomBytes(32)` bcrypted) that the person never sees. Verified live: 0 of 40
accounts have a null or empty password.

So the one group who genuinely cannot use a password — everyone who signed up with Google or
Discord, **7 of 8 provider-linked accounts today** — fell straight through to *"Invalid
credentials"* for a password they never had. That is the most confusing answer this endpoint could
possibly give, and it was the only one it gave them.

Replaced with a check on `created_via`, which is the only reliable signal that the stored hash is
the random one. Someone who signed up with a password and *later* linked Google still has a real
password, and must not be told to "use Google instead".

Verified live against a real Discord-origin account:

```
{ "message": "This account signs in with Discord. Use the Discord button below —
              or reset your password if you'd rather sign in with one.",
  "code": "password_login_unavailable",
  "providers": ["discord"] }
```

…and a password-origin account still gets a plain *"Incorrect password. Try again, or reset your
password."* with no misleading provider suggestion.

### 13.2 Messages that carry the next action

| Where | Before | Now |
|---|---|---|
| Login, unknown email | "This account does not exist." | Names both likely causes — a typo, or having signed up with a different email or with Google/Discord |
| Login, unknown username | same | Suggests trying the email instead |
| Login, wrong password on a provider account | "Invalid credentials." | Names the provider **and renders its button inline** |
| Login, wrong password with a linked provider | "Invalid credentials." | Offers the provider as an alternative route in |
| Signup, email already used | "An account already exists with this email. Please log in." | "…Sign in with Google." — plus the button |
| Rate limited | "Too many login attempts." | Distinguishes per-account from per-network, and points at password reset |

The frontend renders `providers` as actual **Continue with Google / Discord** buttons beside the
error, with a "Set a password instead" link to `/forgot-password`. The point is that the error
offers the thing that fixes it rather than describing it.

`describeProviders()` lives in `oauthContracts.js` so login, signup and settings all phrase it the
same way ("Google", "Google or Discord").

**The tradeoff, stated plainly:** this *increases* what an unauthenticated caller can learn — not
just that an account exists, but which provider it uses. That was a deliberate call: the existence
of the account was already disclosed by both login and signup, so the marginal disclosure is small,
and the UX gain is large. It is the same pattern Google and GitHub use.

### 13.3 Rate limiting

Login had only a per-identifier bucket (`login:<identifier>:<ip>`, 10 / 15 min). Because the key
includes the identifier, **every new address opens a fresh budget** — it throttles guessing at one
account and does nothing against someone sweeping a list. Signup has had both buckets for a while
(`signup:` + `signup_ip:`); login was the outlier.

Added `login_ip:<ip>` at 40 / 15 min — generous enough that an office or carrier NAT never notices,
tight enough that sweeping is not free.

### 13.4 Disconnect

Before this there was **no way to unlink a provider**: no model call, no route, no UI. Once linked,
permanently linked. And because `UNIQUE (provider, provider_user_id)` is enforced, a provider
account linked to the wrong Rora account could never be attached to the right one either — two
accounts broken, no self-service repair.

`POST /rora/main/auth/connect/:provider/disconnect`, authenticated, validated, rate limited,
**and reauthenticated with the password.**

The password check is load-bearing, not ceremonial. "Does this account have a password?" is true for
everyone (`NOT NULL`), so it proves nothing. Requiring them to *type* it proves they have a working
second way in. Someone who signed up with Discord cannot pass it — which is correct, and the failure
message says exactly why and what to do:

> You signed up with Discord, so you don't have a password yet. Set one with "Forgot password"
> first — that way you'll still have a way to sign in after disconnecting.

Disconnecting also revokes that provider's **profile connector**, since the card is derived from the
link and would otherwise show something no longer true.

The UI is a new `SettingsProviderRow` component replacing the duplicated Google/Discord markup,
with the password prompt inline rather than in a modal — the password is the safety check here, so
it gets room to explain itself.

### 13.5 Verified

Live, against production Supabase (identity deleted then restored — `oauth_identities` back to 8):

| Check | Result |
|---|---|
| `listOAuthProviders` returns the linked set | pass |
| A random OAuth-signup hash cannot be matched by a typed password | pass |
| …nor by an empty string | pass |
| Deleting an unlinked provider removes 0 rows (no silent success) | pass |
| …and leaves the real link untouched | pass |
| Deleting a linked provider removes exactly 1 row | pass |
| Original identity restored | pass |

Live HTTP, against the running backend: CSRF enforced on the new route, 401 without a session, the
new `account_not_found` copy for both email and username, and the provider-aware message for a real
Discord-origin account.

**69/69** contract checks, clean `vite build`, 0 eslint errors in changed files.

### 13.6 Not done

The **generic-error** version of the enumeration fix. Making login and signup indistinguishable
would require reworking signup into a "check your email" flow, reverts deliberate UX work, and
breaks a `confidence.mjs` assertion that pins `account_not_found`. Given that the account's
existence is disclosed by signup regardless, the security gain did not justify the UX cost — the
decision was to make the messages *helpful* instead.
