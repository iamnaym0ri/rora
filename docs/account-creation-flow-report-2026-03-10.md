# Rora Account Creation Flow Report (2026-03-10)

## Scope
- Audited the current registration path used by Main (`/rora/main/*`), plus legacy compatibility paths that still exist.
- Mapped what happens for a brand-new user from register UI through authenticated Main shell entry.
- Cataloged account defaults that are visible in repository code.
- Included an explicit outdated-vs-current-Main assessment.

## Executive Summary
- The active signup flow is: **register -> immediate login -> enter Main**.
- Registration itself does **not** auto-join any verse and does **not** proactively create a full `rora_main_settings` row.
- Main currently handles this by loading defaults at read-time and showing empty joined-verse states.
- The flow is **partially outdated / transitional** versus current Main architecture (details in the final section).

## Current End-to-End New Account Flow
1. User opens `/register` UI and submits form.
   - Source: `rora-frontend/src/pages/Register.jsx:19`
   - Source: `rora-frontend/src/pages/Components/form.jsx:101`
2. Frontend posts `{ username, password, name, email }` to `POST /rora/main/register`.
   - Source: `rora-frontend/src/pages/Components/form.jsx:69`
3. Backend `identity.register` validates required fields (`email`, `password`, `username`) and checks existing account by email.
   - Source: `backend-logic/roraArch/services/identityService.js:12`
   - Source: `backend-logic/roraArch/services/identityService.js:16`
4. Backend hashes password (`bcrypt.hash(password, 10)`) and calls Supabase RPC `save_user`.
   - Source: `backend-logic/roraArch/services/identityService.js:25`
   - Source: `backend-logic/roraArch/models/identityModel.js:4`
5. Backend sets session user after register with `{ id, username, email, role }` and `lastActivity`.
   - Source: `backend-logic/roraArch/services/identityService.js:28`
   - Source: `backend-logic/roraArch/services/identityService.js:35`
6. Frontend then immediately calls `login(username, password, "register")` (second auth step).
   - Source: `rora-frontend/src/pages/Components/form.jsx:78`
   - Source: `rora-frontend/src/Auth.jsx:39`
7. Backend login loads `rora` user + `user_profiles` row, verifies password, then writes richer session user:
   `{ id, username, email, role, pfp, banner, bio, name }`.
   - Source: `backend-logic/roraArch/services/identityService.js:61`
   - Source: `backend-logic/roraArch/services/identityService.js:63`
8. Frontend navigates to `/app` and protected routes use `/rora/main/me` session check.
   - Source: `rora-frontend/src/pages/Components/form.jsx:83`
   - Source: `rora-frontend/src/Auth.jsx:24`
   - Source: `rora-frontend/src/pages/Components/protect.jsx:8`

## Default Values Discovered

### 1) Registration and Session Defaults
- Required request fields for register:
  - `email`, `password`, `username` required; `name` optional.
  - Source: `backend-logic/roraArch/services/identityService.js:10`
  - Source: `backend-logic/roraArch/services/identityService.js:12`
- Duplicate-check behavior:
  - Service-level check is by `email` (`findUser(email)`).
  - Source: `backend-logic/roraArch/services/identityService.js:16`
  - Source: `backend-logic/roraArch/models/identityModel.js:15`
- Password storage:
  - Bcrypt, salt rounds `10`.
  - Source: `backend-logic/roraArch/services/identityService.js:25`
- Post-register session payload:
  - `id`, `username`, `email`, `role`; no profile media fields yet.
  - Source: `backend-logic/roraArch/services/identityService.js:28`
- Post-login session payload (what app effectively uses right after signup):
  - `id`, `username`, `email`, `role`, `pfp`, `banner`, `bio`, `name`.
  - Source: `backend-logic/roraArch/services/identityService.js:63`
- Session activity timestamp:
  - `req.session.lastActivity = Date.now()` on both register and login.
  - Source: `backend-logic/roraArch/services/identityService.js:35`
  - Source: `backend-logic/roraArch/services/identityService.js:74`

### 2) Main Settings Defaults (Applied When Reading Settings)
Defined by `buildDefaults()`:
- `account.username/email/name`: from current session user (or `null`)
- `privacy.profileVisibility`: `"public"`
- `privacy.friendRequestPolicy`: `"everyone"`
- `privacy.showOnlineStatus`: `true`
- `notifications.friendRequests`: `true`
- `notifications.mentions`: `true`
- `notifications.verseActivity`: `true`
- `notifications.directMessages`: `true`
- `social.prioritizeFriendsInFeed`: `true`
- `social.includeFriendVerseActivityInOverview`: `true`
- `platform.dashboardDensity`: `"comfortable"`
- `platform.quickSwitchPinnedVerses`: `[]`
- `verses.defaultVerse`: `null`
- `verses.autoSyncSubaccounts`: `true`
- `verses.favouriteVerses`: `[]`
- `intelligence.recommendVerses`: `true`
- `intelligence.explainRecommendations`: `true`
- `settings_version`: `1`
- Source: `backend-logic/roraArch/contracts/mainSettingsSchema.js:12`
- Source: `backend-logic/roraArch/contracts/mainSettingsSchema.js:62`

Important behavior:
- Defaults are merged at `GET /settings` read-time (`deepMerge(defaults, stored)`).
- A settings row is only persisted via explicit update/upsert paths.
- Source: `backend-logic/roraArch/services/settingsService.js:208`
- Source: `backend-logic/roraArch/services/settingsService.js:218`
- Source: `backend-logic/roraArch/models/settingsModel.js:62`

### 3) Profile Privacy Defaults
`DEFAULT_PRIVACY` in profile contract:
- `saved_content_visibility`: `friends`
- `friends_activity_visibility`: `self`
- `verse_activity_visibility`: `friends`
- `connector_activity_visibility`: `self`
- `friend_list_visibility`: `friends`
- `online_status_visibility`: `friends`
- `joined_verse_count_visibility`: `public`
- `subaccount_count_visibility`: `public`
- `content_count_visibility`: `public`
- `banner_visibility`: `public`
- `background_visibility`: `public`
- Source: `backend-logic/roraArch/contracts/profilePrivacy.js:21`

### 4) Verse Subaccount Defaults (Not Created During Signup)
Subaccounts are created on verse join paths, not during register:
- Join flow creates subaccount through `identityModel.subAccCreation(...)`.
  - Source: `backend-logic/roraArch/services/verseHubService.js:264`
- Base `profiledata` defaults for new subaccount:
  - `username`, `name`, `pfp`, `banner`, `bio` from user fallback values.
  - Source: `backend-logic/roraArch/models/identityModel.js:68`
- For `aesthetics` verse only, default `acc_settings`:
  - `prefs.dm_allow: "all"`
  - `prefs.profile_visibility: "public"`
  - empty arrays for blocked/chatrooms/followers/following/dm_threads
  - `followers_count: 0`, `following_count: 0`
  - Source: `backend-logic/roraArch/models/identityModel.js:76`
- Other verses default `acc_settings` is `{}`.
  - Source: `backend-logic/roraArch/models/identityModel.js:90`

## What a Brand-New User Sees in Main
- If no joined verses exist, Main shell verse settings UI shows:
  - `"No verses joined yet. Join one from Verse Hub."`
  - Source: `rora-frontend/src/main/MainShell.jsx:1316`
- Main verse settings context loads from:
  1. `/rora/main/verses/joined-list` (preferred)
  2. fallback `/rora/main/verses/joined`
  3. fallback `/rora/main/verses/hub`
  - Source: `rora-frontend/src/main/MainShell.jsx:666`
  - Source: `rora-frontend/src/main/MainShell.jsx:683`
  - Source: `rora-frontend/src/main/MainShell.jsx:696`

## Legacy/Compatibility Paths Still Present
- App still mounts `/shell` controller as compatibility path.
  - Source: `backend-logic/routes.js:7`
- README states frontend uses `/rora/main` and `/shell` remains compatibility only.
  - Source: `backend-logic/roraArch/README.md:39`
- `shared/middleman.js` still points to `/shell/createSubaccount` (legacy bridge artifact).
  - Source: `backend-logic/shared/middleman.js:11`

## Outdated vs Current Rora Main Assessment
Verdict: **Partially outdated (transitional), not fully broken.**

### Confirmed Current/Aligned
- Frontend register/login paths use `/rora/main/*` (current architecture).
- Legacy `/shell` controller is mostly a compatibility wrapper to `roraArch` service barrels.
- Source: `backend-logic/roraShell/shellController.js:5`
- Source: `backend-logic/roraArch/mainService.js:3`

### Confirmed Outdated or Lagging
1. **Double-auth handshake after signup**
- Register already sets session server-side, but frontend still performs immediate login.
- This is redundant and legacy-feeling relative to cleaner one-step onboarding.
- Source: `backend-logic/roraArch/services/identityService.js:28`
- Source: `rora-frontend/src/pages/Components/form.jsx:78`

2. **No onboarding bootstrap for Main-first context**
- Signup does not initialize joined verse state/default verse.
- Current Main expects joined/default/favourite/pinned context and handles empty-state fallback.
- This makes first-run experience valid but sparse.
- Source: `backend-logic/roraArch/services/identityService.js:9`
- Source: `rora-frontend/src/main/MainShell.jsx:1316`
- Source: `backend-logic/roraArch/services/settingsService.js:131`

3. **Settings persistence begins late**
- Full defaults exist in schema, but no explicit register-time write to `rora_main_settings`.
- Defaults are mostly synthesized during reads until first settings mutation.
- Source: `backend-logic/roraArch/services/settingsService.js:218`
- Source: `backend-logic/roraArch/models/settingsModel.js:62`

4. **Legacy artifacts still in tree**
- `/shell` mount remains and old bridge helper still targets `/shell/createSubaccount`.
- Even if not actively used by current frontend, this indicates transitional state.
- Source: `backend-logic/routes.js:7`
- Source: `backend-logic/shared/middleman.js:11`

## Data Gaps / Limits
- Exact DB-level defaults from RPC internals are **not** visible in this repository:
  - `save_user`
  - `create_sub_account`
- Therefore values like default `role`, exact initial `user_profiles` column values, and SQL-side constraints cannot be fully verified from local code alone.
- Source: `backend-logic/roraArch/models/identityModel.js:4`
- Source: `backend-logic/roraArch/models/identityModel.js:92`

