# Account Creation V2 — Implementation Report

## 1. Migrations Added

**File:** `backend-logic/migrations/002_auth_providers_and_email_verification.sql`
**Applied to:** Supabase project `tsghhaohnxlbdsrawsbc`

| Change | Details |
|--------|---------|
| `rora.email_verified` | `boolean NOT NULL DEFAULT false` |
| `rora.created_via` | `text NULL` — values: "password", "google", "discord" |
| `rora.last_login_at` | `timestamptz NULL` |
| `oauth_identities` table | Provider linkage — `UNIQUE(provider, provider_user_id)` + `UNIQUE(user_id, provider)` |
| `email_verification_codes` table | Secure hashed codes, attempt tracking, expiry, indexed on `(lower(email), purpose, created_at DESC)` |
| `pending_signups` table | UUID token PK, 30-min expiry, supports both password and OAuth flows |

---

## 2. New Endpoints + Request/Response Contracts

All mounted under `/rora/main/auth/`.

### Email/Password 3-Step Signup

#### A) `POST /rora/main/auth/signup/start`
- **Request:** `{ email, password }`
- **Response:** `{ signupToken, message: "Verification code sent" }`
- **Errors:** 400 (validation), 409 `email_taken`, 429 `rate_limited`, 503 `email_sender_not_configured`

#### B) `POST /rora/main/auth/signup/verify-email`
- **Request:** `{ signupToken, code }`
- **Response:** `{ message: "Email verified" }`
- **Errors:** 400 `code_invalid`, 404 `token_not_found`, 410 `token_expired` / `code_expired`, 429 `code_invalid_locked` / `rate_limited`

#### C) `POST /rora/main/auth/signup/complete-profile`
- **Request:** `{ signupToken, username, name? }`
- **Response:** `201 { message: "Account created", user: sessionUser }`
- **Errors:** 400 (username validation), 409 `username_taken` / `email_taken`, 404/410 (token issues)

### OAuth (Google + Discord)

#### D) `GET /rora/main/auth/google/start` — Redirects to Google consent
#### E) `GET /rora/main/auth/google/callback` — Handles Google redirect
#### F) `GET /rora/main/auth/discord/start` — Redirects to Discord consent
#### G) `GET /rora/main/auth/discord/callback` — Handles Discord redirect

**Callback behavior:**
1. Existing identity → login + redirect to `/app`
2. Email matches existing user → link identity + login + redirect to `/app`
3. New user → create pending signup → redirect to `/register/complete?token=<token>&via=<provider>`

#### H) `POST /rora/main/auth/oauth/complete-profile`
- **Request:** `{ signupToken, username, name? }`
- **Response:** `201 { message: "Account created", user: sessionUser }`

### Account Linking (logged-in users)

#### I) `GET /rora/main/auth/connect/google/start` — requireAuth
#### J) `GET /rora/main/auth/connect/google/callback` — requireAuth
#### K) `GET /rora/main/auth/connect/discord/start` — requireAuth
#### L) `GET /rora/main/auth/connect/discord/callback` — requireAuth

---

## 3. Username Rules Enforcement

Validation via `usernamePolicy.js` (unchanged, reused exactly):

| Rule | Example Valid | Example Invalid |
|------|-------------|-----------------|
| Length 3–30 | `ab_` (3) | `ab` (2) |
| A-Z, a-z, 0-9, `_`, `.` | `josh.ny_` | `josh@ny` |
| Cannot start with `.` | `_josh` | `.josh` |
| Cannot end with `.` | `josh_` | `josh.` |
| Underscore trailing OK | `josh__` | — |
| Case-insensitive uniqueness | DB index `rora_username_lower_uniq` | — |

---

## 4. Session Behavior

All flows end with the same canonical session contract:

```js
req.session.user = buildSessionUser({ userRow, profileRow });
req.session.lastActivity = Date.now();
```

The `buildSessionUser` contract produces: `{ id, username, email, role, pfp, banner, bio, name }`

| Flow | How session is set |
|------|--------------------|
| Legacy `/register` | Directly after save_user RPC (dev only; returns 410 in production) |
| Legacy `/login` | After bcrypt compare |
| Email signup `/auth/signup/complete-profile` | After user creation via `createUserAndSetSession()` |
| OAuth callback (existing user) | After identity lookup |
| OAuth callback (email match) | After identity linking |
| OAuth complete `/auth/oauth/complete-profile` | After user creation via `createUserAndSetSession()` |

---

## 5. Backward Compatibility

- `POST /rora/main/register` — **Preserved** as dev shortcut. In `NODE_ENV=production`, returns `410 register_disabled`.
- `POST /rora/main/login` — **Unchanged**. Works for all users (password-based).
- All existing routes, session model, and middleware remain untouched.

---

## 6. New Files Created

| File | Purpose |
|------|---------|
| `roraArch/models/authOnboardingModel.js` | DB ops for pending_signups, verification codes, oauth_identities |
| `roraArch/contracts/oauthContracts.js` | Google/Discord profile extraction + provider validation |
| `roraArch/services/authOnboardingService.js` | All auth flow route handlers + rate limiting |
| `roraArch/services/emailSender.js` | Email abstraction (dev: log, prod: Resend API) |
| `roraArch/services/passportSetup.js` | Passport strategies for Google + Discord |
| `migrations/002_auth_providers_and_email_verification.sql` | DB migration |

**Modified files:**
- `server.js` — added `passport.initialize()` middleware
- `roraArch/mainController.js` — mounted 12 new auth routes
- `roraArch/services/identityService.js` — added production guard on legacy `/register`
- `package.json` — added `passport`, `passport-google-oauth20`, `passport-discord-auth`

---

## 7. Env Vars Required

### Required for OAuth (prod)
```
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=https://your-domain.com/rora/main/auth/google/callback

DISCORD_CLIENT_ID=
DISCORD_CLIENT_SECRET=
DISCORD_CALLBACK_URL=https://your-domain.com/rora/main/auth/discord/callback
```

### Required for Email (prod)
```
EMAIL_SENDER_MODE=resend          # "log" for dev (default), "resend" for prod
RESEND_API_KEY=re_xxx             # only needed if mode=resend
EMAIL_FROM_ADDRESS=noreply@rora.app
```

### Optional
```
OAUTH_REDIRECT_SUCCESS_URL=/app
OAUTH_REDIRECT_COMPLETE_URL=/register/complete
OAUTH_REDIRECT_ERROR_URL=/login
```

---

## 8. What Frontend (Codex) Must Do Next

1. **Email signup wizard** — 3-step form:
   - Step 1: Email + password → `POST /auth/signup/start` → receive `signupToken`
   - Step 2: 6-digit code input → `POST /auth/signup/verify-email`
   - Step 3: Username (+ optional name) → `POST /auth/signup/complete-profile` → logged in
2. **OAuth buttons** — "Sign up with Google" / "Sign up with Discord":
   - Redirect to `GET /auth/google/start` or `GET /auth/discord/start`
   - Handle callback redirect to `/register/complete?token=<token>&via=<provider>`
   - On that page, collect username → `POST /auth/oauth/complete-profile`
3. **Error handling** — surface error codes inline:
   - `email_taken` → "Email already registered, try logging in"
   - `username_taken` → "Username unavailable"
   - `code_invalid` → "Wrong code, X attempts remaining"
   - `code_invalid_locked` → "Too many attempts, request new code"
   - `rate_limited` → "Too many requests, try again later"
   - `token_expired` → "Session expired, start over"
4. **Account linking UI** — Settings page "Connected Accounts" section:
   - "Connect Google" → `GET /auth/connect/google/start`
   - "Connect Discord" → `GET /auth/connect/discord/start`

---

## 9. Verification Curl Commands

### A) Password Signup Flow
```bash
# Step 1: Start signup
curl -X POST http://localhost:5000/rora/main/auth/signup/start \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"email":"test@example.com","password":"mypassword123"}'
# → { signupToken: "uuid...", message: "Verification code sent" }
# → Check server logs for code (EMAIL_SENDER_MODE=log)

# Step 2: Verify email
curl -X POST http://localhost:5000/rora/main/auth/signup/verify-email \
  -H "Content-Type: application/json" \
  -c cookies.txt \
  -d '{"signupToken":"<token>","code":"123456"}'
# → { message: "Email verified" }

# Step 3: Complete profile
curl -X POST http://localhost:5000/rora/main/auth/signup/complete-profile \
  -H "Content-Type: application/json" \
  -b cookies.txt -c cookies.txt \
  -d '{"signupToken":"<token>","username":"testuser","name":"Test User"}'
# → 201 { message: "Account created", user: {...} }

# Verify session
curl http://localhost:5000/rora/main/me -b cookies.txt
# → { user: { id, username: "testuser", ... } }
```

### B) Invalid Username
```bash
curl -X POST http://localhost:5000/rora/main/auth/signup/complete-profile \
  -H "Content-Type: application/json" \
  -d '{"signupToken":"<token>","username":".bad"}'
# → 400 { code: "invalid_username_starts_with_period" }
```

### C) Duplicate Email
```bash
curl -X POST http://localhost:5000/rora/main/auth/signup/start \
  -H "Content-Type: application/json" \
  -d '{"email":"existing@example.com","password":"password123"}'
# → 409 { code: "email_taken" }
```

### DB Sanity Queries
```sql
-- Check oauth_identities
SELECT * FROM oauth_identities ORDER BY created_at DESC LIMIT 10;

-- Check email_verified flips
SELECT id, username, email, email_verified, created_via FROM rora ORDER BY id DESC LIMIT 10;

-- Check pending_signups cleaned up
SELECT * FROM pending_signups WHERE expires_at > now();
```
