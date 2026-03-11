# Account Creation V1 — Beta Hardening Report

**Date:** 2026-03-10
**Scope:** DB integrity, deterministic defaults, session/cookie correctness, validation hardening

---

## 1) DB Migrations Added

**File:** `backend-logic/migrations/001_account_creation_hardening.sql`

### 1.1 Username Uniqueness (Case-Insensitive)
```sql
CREATE UNIQUE INDEX IF NOT EXISTS rora_username_lower_uniq ON rora (lower(username));
ALTER TABLE rora ALTER COLUMN username SET NOT NULL;
ALTER TABLE rora ADD CONSTRAINT rora_username_trimmed CHECK (username = btrim(username));
```

### 1.2 Email Uniqueness (Case-Insensitive)
```sql
CREATE UNIQUE INDEX IF NOT EXISTS rora_email_lower_uniq ON rora (lower(email));
ALTER TABLE rora ALTER COLUMN email SET NOT NULL;
```

### 1.3 Profile Row Integrity
```sql
CREATE UNIQUE INDEX IF NOT EXISTS user_profiles_user_id_uniq ON user_profiles (user_id);
-- FK: user_profiles.user_id → rora.id ON DELETE CASCADE (if not already present)
```

### 1.4 Counter Defaults — SKIPPED
- No counter columns exist on `user_profiles`. Columns are: id, user_id, profile_picture, banner_picture, bio, background_image, privacy_settings.
- Counters are computed at query time or stored elsewhere.

### Pre-Migration Data Check (All Clean)
- No case-insensitive username duplicates found
- No case-insensitive email duplicates found
- No NULL usernames or emails
- No untrimmed usernames
- Migration applied cleanly with no data conflicts

---

## 2) Defaults Enforced

### New File: `roraArch/contracts/newAccountDefaults.js`

Single source of truth for fresh account initialization:

| Field | Default Value |
|---|---|
| profile_picture | `null` (frontend renders default avatar) |
| banner_picture | `null` (frontend renders black) |
| background_image | `null` (frontend renders black) |
| bio | `""` (empty string; DB default is `'Add Bio'`) |
| profile_visibility | `"public"` |
| privacy_settings | `DEFAULT_PRIVACY` from profilePrivacy.js |

Note: No counter columns exist on `user_profiles` — counters are computed at query time.

### Settings Bootstrap
- On register, `rora_main_settings` row is created immediately with `buildDefaults(user)` + `settings_version` stamp.
- No longer relies on read-time default merging for fresh accounts.

### Profile Ensure
- After `save_user` RPC, `ensureProfileDefaults()` fills any null/missing profile fields.
- Never overwrites existing non-empty values.
- Safe for accounts created by the RPC that may already set some fields.

---

## 3) Session/Register Flow Changes

### Before
```
register() → sets partial session: { id, username, email, role }
             → returns { message } only
             → frontend must call login() to get full session with pfp/banner/bio/name
```

### After
```
register() → validates input (username policy + email + password)
           → checks duplicates (case-insensitive, friendly 409s)
           → creates user via save_user RPC
           → ensures profile defaults
           → persists settings row with defaults
           → loads full profile
           → sets FULL session via buildSessionUser(): { id, username, email, role, pfp, banner, bio, name }
           → returns { message, user: sessionUser }
```

### Shared Helper: `roraArch/contracts/sessionUser.js`
```js
buildSessionUser({ userRow, profileRow }) → { id, username, email, role, pfp, banner, bio, name }
```
- Used by both `register()` and `login()` — eliminates drift.
- Login refactored to use the same helper.

### Backward Compatibility
- Frontend can still call login after register — it will just refresh the (already complete) session.
- No breaking changes to request shape or response structure.

---

## 4) Error Contract

### 400 Errors (Validation)

| Code | When |
|---|---|
| `invalid_username_length` | Username not 3–30 chars |
| `invalid_username_charset` | Contains chars outside `[A-Za-z0-9_.]` or has whitespace |
| `invalid_username_starts_with_period` | Username starts with `.` |
| `invalid_username_ends_with_period` | Username ends with `.` |
| `invalid_email` | Missing or invalid email format |
| `invalid_password` | Missing password |
| `invalid_password_length` | Password shorter than 8 chars |

**Sample 400 response:**
```json
{ "message": "Username must be between 3 and 30 characters.", "code": "invalid_username_length" }
```

### 409 Errors (Conflict)

| Code | When |
|---|---|
| `username_taken` | Username already exists (case-insensitive) |
| `email_taken` | Email already exists (case-insensitive) |

**Sample 409 response:**
```json
{ "message": "This username is already taken.", "code": "username_taken" }
```

### DB Constraint Fallback
If the pre-flight checks miss a race condition, the DB unique constraint violation (code `23505`) is caught and mapped to the appropriate 409 error.

---

## 5) Cookie/Session Settings Audit

**Current settings in `server.js`:**
```js
session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,      // ✅ Prevents XSS access to cookie
    secure: true,        // ✅ HTTPS only
    sameSite: "none",    // ✅ Required for cross-origin (frontend:5173, backend:5000)
    maxAge: 86400000,    // 24 hours
  },
})
```

**Assessment:** Settings are appropriate for the current architecture (cross-origin frontend/backend). `sameSite: "none"` + `secure: true` is the correct combination for cross-origin credential sharing. No changes needed.

**Note:** `trust proxy` is set to `1` — correct for deployments behind a reverse proxy (Render, Railway, etc.).

---

## 6) New Files Created

| File | Purpose |
|---|---|
| `roraArch/contracts/newAccountDefaults.js` | Canonical defaults for new accounts |
| `roraArch/contracts/sessionUser.js` | Shared session user builder |
| `roraArch/contracts/usernamePolicy.js` | Username, email, password validation |
| `migrations/001_account_creation_hardening.sql` | DB constraints and indexes |

## 7) Files Modified

| File | Changes |
|---|---|
| `roraArch/services/identityService.js` | Full register rewrite (validation, defaults, session fix); login refactored to use buildSessionUser |
| `roraArch/models/identityModel.js` | Added findUserByEmail, findUserByUsername, ensureProfileDefaults |

---

## 8) Verification Checklist

### Register success creates all rows:
```bash
# After registering with username "testuser", email "test@example.com":
curl -X POST http://localhost:5000/rora/main/register \
  -H "Content-Type: application/json" \
  -d '{"username":"testuser","password":"password123","email":"test@example.com","name":"Test"}'
# Expected: 201 with { message, user: { id, username, email, role, pfp, banner, bio, name } }
```

### Verify rows in DB:
```sql
-- User row
SELECT id, username, email, role FROM rora WHERE lower(username) = 'testuser';

-- Profile row with defaults
SELECT user_id, profile_picture, banner_picture, background_image, bio, profile_visibility
FROM user_profiles WHERE user_id = <id>;

-- Settings row
SELECT user_id, settings->'settings_version' AS version
FROM rora_main_settings WHERE user_id = <id>;
```

### Session populated without login:
```bash
# GET /me should return full user without calling /login
curl http://localhost:5000/rora/main/me --cookie <session-cookie>
# Expected: { user: { id, username, email, role, pfp, banner, bio, name } }
```

### Duplicate username (case-insensitive):
```bash
curl -X POST http://localhost:5000/rora/main/register \
  -H "Content-Type: application/json" \
  -d '{"username":"TestUser","password":"password123","email":"other@example.com"}'
# Expected: 409 { code: "username_taken" }
```

### Duplicate email:
```bash
curl -X POST http://localhost:5000/rora/main/register \
  -H "Content-Type: application/json" \
  -d '{"username":"otheruser","password":"password123","email":"test@example.com"}'
# Expected: 409 { code: "email_taken" }
```

### Invalid username:
```bash
# Too short
curl -X POST ... -d '{"username":"ab","password":"password123","email":"x@x.com"}'
# Expected: 400 { code: "invalid_username_length" }

# Starts with period
curl -X POST ... -d '{"username":".bad","password":"password123","email":"x@x.com"}'
# Expected: 400 { code: "invalid_username_starts_with_period" }

# Invalid chars
curl -X POST ... -d '{"username":"no spaces","password":"password123","email":"x@x.com"}'
# Expected: 400 { code: "invalid_username_charset" }
```

### Existing accounts unaffected:
```bash
# Login with existing credentials should still work identically
curl -X POST http://localhost:5000/rora/main/login \
  -H "Content-Type: application/json" \
  -d '{"identifier":"existinguser","password":"existingpass"}'
```

---

## 9) What Codex Must Do Next (Frontend)

1. **Remove redundant post-register login call** — Register now returns full session. The frontend can navigate directly to the app after register returns 201.
2. **Display validation errors** — Map error `code` fields to user-facing messages in the register form (username_taken, invalid_username_length, etc.).
3. **Show defaults in UI** — Ensure pfp/banner render correctly when `null` (default avatar component, black banner).
4. **Optional onboarding screen** — After register, show a "Complete your profile" step (upload pfp, set bio).
5. **Password strength indicator** — Optional UX hint (not enforced server-side beyond min 8 chars).

---

## 10) Risks/Notes for Phase 1 Passport (Google/Apple)

### Username Generation
- OAuth users won't provide a username — need auto-generation strategy (e.g., `google_<first4chars><random4digits>`)
- Must still pass username policy validation
- Must check uniqueness and retry with suffix if taken

### Email Mapping
- Google: email is always available and verified
- Apple: may use Private Relay (`privaterelay.appleid.com`) — email is real but obscured
- Strategy: accept Apple relay emails as-is, store the relay address, don't try to resolve the real one

### Account Linking
- If a user registers with email, then later tries Google OAuth with same email: need merge/link flow
- Recommendation: detect existing account by email, prompt user to link rather than creating duplicate

### Session Contract
- `buildSessionUser()` already handles all session fields — OAuth flows just need to provide `userRow` and `profileRow` in the same shape
- No session contract changes needed for Passport integration
