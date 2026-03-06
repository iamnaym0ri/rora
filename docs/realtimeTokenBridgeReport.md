# Realtime Token Bridge Report

**Date:** 2026-03-06
**Scope:** Backend-authoritative Supabase Realtime token bridge for messaging

---

## 1) Files Changed

### Backend
| File | Change |
|---|---|
| `roraArch/services/realtimeTokenService.js` | **NEW** — Mints short-lived Supabase-compatible JWTs from cookie session |
| `roraArch/mainController.js` | Added `GET /rora/main/realtime/token` route + import |

### Frontend
| File | Change |
|---|---|
| `src/main/messages/lib/realtimeAdapter.js` | Rewrote with token bridge: fetches JWT before subscribing, auto-refresh at 75% TTL, graceful fallback |
| `src/main/messages/MessagesSection.jsx` | Added `TOKEN_UNAVAILABLE` to realtime fallback triggers |

### Database Migrations
| Migration | Description |
|---|---|
| `update_rls_policies_use_app_user_id_claim` | Replaced all 6 messaging RLS policies to use `app_user_id` claim; created `get_app_user_id()` helper function |
| `add_messaging_tables_to_realtime_publication` | Added `main_messages` and `dm_messages` to `supabase_realtime` publication |

---

## 2) JWT Token Structure

**Endpoint:** `GET /rora/main/realtime/token` (cookie-session authenticated)

**Response:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "expiresAt": "2026-03-06T12:10:00.000Z",
  "ttlSeconds": 600
}
```

**JWT Claims:**
```json
{
  "aud": "authenticated",
  "role": "authenticated",
  "iss": "supabase",
  "sub": "deterministic-uuidv5-from-user-id",
  "iat": 1741262400,
  "exp": 1741263000,
  "app_user_id": 42
}
```

| Claim | Purpose |
|---|---|
| `role: "authenticated"` | Supabase RLS evaluates policies for `authenticated` role |
| `aud: "authenticated"` | Required by Supabase JWT validation |
| `sub` | UUIDv5 derived from `rora-user-${userId}` — stable, deterministic, satisfies UUID requirement |
| `app_user_id` | Integer user ID used by RLS policies for membership checks |
| `exp` | 10-minute TTL |

**Env var required:** `SUPABASE_JWT_SECRET` — the JWT secret from Supabase dashboard (Settings → API → JWT Secret). This is NOT the service role key.

**TTL:** 10 minutes. Frontend refreshes at 75% (7.5 minutes).

---

## 3) RLS Policy Logic Summary

All policies target the `authenticated` role only (not `public` or `anon`).

**Helper function:** `public.get_app_user_id()` — extracts `(jwt ->> 'app_user_id')::bigint`

### Main messaging
- **main_messages** SELECT: allowed iff `main_message_participants` has a row matching `thread_id` + `user_id = get_app_user_id()`
- **main_message_threads** SELECT: same membership check via `main_message_participants`
- **main_message_participants** SELECT: allowed iff `user_id = get_app_user_id()`

### Verse DM messaging
- **dm_messages** SELECT: allowed iff `dm_members` has a row matching `thread_id` where `subaccount_id` belongs to a `verse_sub_accounts` row with `user_id = get_app_user_id()` and `deactivated_at IS NULL`
- **dm_threads** SELECT: same membership check via `dm_members` → `verse_sub_accounts`
- **dm_members** SELECT: allowed iff `subaccount_id` belongs to user's active verse subaccounts

### Safety guarantees
- `anon` role: no policies grant access → blocked
- `authenticated` without valid `app_user_id`: `get_app_user_id()` returns NULL → no membership match → blocked
- Non-member `authenticated`: membership check fails → blocked
- `service_role` (backend): bypasses RLS entirely → works for all server operations

---

## 4) Publication Verification

```
supabase_realtime → main_messages ✓
supabase_realtime → dm_messages   ✓
```

Both tables confirmed in `supabase_realtime` publication via `pg_publication_tables`.

---

## 5) End-to-End Realtime Flow

### How it works
1. User logs in via cookie session (existing auth)
2. Frontend enables realtime (`VITE_MAIN_MESSAGES_ENABLE_REALTIME=1`)
3. `realtimeAdapter.js` calls `GET /rora/main/realtime/token` (cookie-authenticated)
4. Backend mints JWT with `app_user_id` claim, signs with `SUPABASE_JWT_SECRET`
5. Frontend calls `supabase.realtime.setAuth(token)` on the client
6. Client subscribes to `postgres_changes` INSERT on `main_messages` / `dm_messages` with `thread_id` filter
7. Supabase Realtime evaluates RLS policies using the JWT → only delivers rows the user can SELECT
8. Token auto-refreshes at 75% TTL (every ~7.5 minutes)

### Failure handling
- If token fetch fails → `onStatus("TOKEN_UNAVAILABLE")` → `setRealtimeFallback(true)` → polling continues
- If channel errors/times out → same fallback path
- Polling always works regardless of realtime status (it's additive, not replacing)

### Verification approach
**A) Member delivery:** User A opens thread they belong to → subscribe with token → INSERT into that thread → A receives event via RLS membership check PASS.

**B) Non-member leakage:** User B subscribes to thread they don't belong to → INSERT into that thread → B receives nothing because RLS membership check FAILS → no event delivered.

**C) Token expiry:** Token expires after 10 minutes → refresh timer fires at 7.5 minutes → new token fetched → `setAuth()` called → subscriptions continue seamlessly. If refresh fails, channel may error → fallback to polling.

---

## 6) Codex Handoff

### How frontend fetches/refreshes token
- `realtimeAdapter.js` handles everything automatically
- `ensureRealtimeToken()` is called before each subscription
- Token refresh is scheduled at 75% of TTL (7.5 min for 10-min TTL)
- `clearRealtimeToken()` is exported for cleanup on logout (not yet wired — wire to logout handler if needed)

### Env flags
| Flag | Value | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | Your Supabase project URL | Required for realtime |
| `VITE_SUPABASE_ANON_KEY` | Your Supabase anon key | Required for realtime client init |
| `VITE_MAIN_MESSAGES_ENABLE_REALTIME` | `1` to enable | Keep OFF in production until backend is deployed with `SUPABASE_JWT_SECRET` |

### Backend env
| Var | Value | Notes |
|---|---|---|
| `SUPABASE_JWT_SECRET` | From Supabase dashboard → Settings → API → JWT Secret | Required for token minting |

### What to keep OFF until verified
1. Do NOT set `VITE_MAIN_MESSAGES_ENABLE_REALTIME=1` in production until:
   - Backend is deployed with `SUPABASE_JWT_SECRET` set
   - `GET /rora/main/realtime/token` returns valid tokens
   - RLS policies are verified (migration applied)
   - Publication includes messaging tables (migration applied)
2. Once all above confirmed, set `VITE_MAIN_MESSAGES_ENABLE_REALTIME=1` in Vercel env

### Safe enablement checklist
- [ ] Backend deployed with `SUPABASE_JWT_SECRET` env var
- [ ] `GET /rora/main/realtime/token` returns `{ token, expiresAt, ttlSeconds }` for logged-in users
- [ ] RLS migration `update_rls_policies_use_app_user_id_claim` applied (done)
- [ ] Publication migration `add_messaging_tables_to_realtime_publication` applied (done)
- [ ] Local test: enable realtime flag, verify INSERT events arrive for member threads
- [ ] Local test: verify non-member receives no events
- [ ] Set `VITE_MAIN_MESSAGES_ENABLE_REALTIME=1` in Vercel production env
