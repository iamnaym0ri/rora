# Messaging V2 DB Verification Report
Date: March 6, 2026
Scope: Verification pass requested by `docs/parkingLot.md` for realtime, RLS, schema columns, unread behavior, and auth reality.

## Environment Clarification (Added March 6, 2026)
- This repository backend is a **local development backend**, not the production backend.
- Production backend is deployed separately and already integrated.
- Impact on interpretation:
  - Code-path findings in this report apply to the **local dev codebase**.
  - Direct Supabase API tests were executed with the credentials available locally (service-role key), which is useful for DB sanity checks but is **not a full replacement** for production user-path validation (`anon key + real app session/JWT`).

## 1) Supabase Auth / Realtime Auth Reality
- `authenticated per-user supabase session exists in frontend`: **No**
- Evidence:
  - Frontend Supabase client is anon-key based only in [supabaseClient.js](/c:/Users/Joshua/projects/rora/rora-frontend/src/main/lib/supabaseClient.js).
  - Client config sets `persistSession: false` and no login/session flow.
  - Repo search found no frontend usage of `supabase.auth.*`, `setSession`, `getSession`, `signIn`, or `onAuthStateChange`.
  - Frontend env file [`.env`](/c:/Users/Joshua/projects/rora/rora-frontend/.env) has no `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY`.
  - Supabase Auth admin list returned `users: []` before this verification run (no existing auth users).
- Implication:
  - In local repo code, realtime+RLS membership checks cannot work per-user from frontend wiring alone.
  - This is not a direct claim about production if production uses different runtime wiring/config.

## 2) Schema Verification
- `dm_members.last_read_at`: **Present**
  - Sample row read succeeded with fields `thread_id, subaccount_id, joined_at, last_read_at`.
  - Updates to `last_read_at` succeeded.
- `dm_messages.attachments`: **Present**
  - Sample row read succeeded with `attachments` field.
  - Insert with `attachments: []` succeeded.
- `main_messages.attachments`: **Present**
  - Column-select probe succeeded for `attachments`.
  - Insert with `attachments: []` succeeded.
- Result: **Pass** for required columns existing and writable.

## 3) RLS Verification
- `RLS ON/OFF exact toggle per table`: **Not directly queryable via PostgREST**
  - Attempts to inspect `pg_catalog` / `information_schema` through REST failed with:
    - `PGRST106 Invalid schema: pg_catalog`
    - Exposed schemas reported: `public, graphql_public`
- `Policy list from pg_policies`: **Not directly queryable via current access path**

### Runtime access-control evidence (limited by credential type)
- I created temporary authenticated Supabase users via `/auth/v1/admin/users` and used their access tokens.
- A token marked as non-member (`app_metadata.user_id=999999`, `subaccount_id=999999`) was verified not present in membership tables (`count=0` in `main_message_participants`, `dm_members`, `verse_sub_accounts` for `999999`).
- Despite that, non-member authenticated token could:
  - `SELECT dm_messages` (200 with real rows)
  - `SELECT dm_members` (200 with real rows)
  - `SELECT main_message_participants` (200 with real rows)
  - `INSERT dm_messages` (201, row returned)
  - `INSERT main_messages` (201, row returned)
  - `PATCH dm_members.last_read_at` (200, row returned)
- Important limitation:
  - These requests used `apikey=<service_role_key>` (no anon key was available in local env).
  - Because of that, this test cannot conclusively represent production user-path RLS behavior.

### Security status
- `Any risky public/auth policies`: **Potentially yes (requires production-path validation)**
- Current status:
  - Security posture is **not proven safe**.
  - Root cause and true production impact remain unresolved without:
    - policy metadata visibility (`pg_policies`), and/or
    - validation using production-path credentials (`anon key + real app JWT/session`).

## 4) Realtime Publication Verification
- `publication name`: **Unknown (catalog blocked)**
- `tables included in publication`: **Could not be confirmed by metadata query**
- Runtime verification used as fallback:
  - Subscriptions reached `SUBSCRIBED` state for both `dm_messages` and `main_messages`.
  - Service-role inserts succeeded for both tables.
  - No `postgres_changes` insert event was received for marker rows (with and without filters, up to 12s wait).
- Result:
  - Realtime DB-change delivery could not be demonstrated with the local verification path.
  - This is **inconclusive for production**; likely causes are still publication/replication/config mismatch in the tested environment.

## 5) Realtime Runtime Tests
- Member realtime works for main thread: **Not validated (Inconclusive)**
  - No insert event observed in local verification path.
- Member realtime works for verse thread: **Not validated (Inconclusive)**
  - No insert event observed in local verification path.
- Non-member leakage realtime test: **Inconclusive**
  - No realtime events were delivered to any tested client in this run.

## 6) Unread Correctness Test (`last_read_at`)
- Test method:
  - Created temporary DM thread with members `subaccount_id=1` and `12`.
  - Baseline: `last_read_at=null`, unread count `0`.
  - Inserted 2 messages from other member (`subaccount_id=12`) -> unread `2`.
  - Marked read by updating `dm_members.last_read_at` with app-style timestamp (`new Date().toISOString()`).
- Result:
  - `last_read_at` updated successfully, but unread remained `2` instead of `0`.
- Concrete evidence:
  - Message times:
    - `2026-03-06T09:49:14.913862+00:00`
    - `2026-03-06T09:49:15.059851+00:00`
  - Mark-read timestamp written:
    - `2026-03-06T09:49:13.718+00:00`
  - Mark-read time was earlier than message creation times due clock skew.
- Verdict:
  - **Fail** for robust unread correctness under clock skew.
  - Current mark-read implementation using app-server clock is vulnerable.

## 7) Conclusions + Next Steps
- Realtime status:
  - Local verification did not observe DB-change realtime delivery for `dm_messages` / `main_messages`.
  - Production behavior must be confirmed using production runtime path.
- Security status:
  - **Security not yet verified safe** for production-path client access.
  - Immediate production-path verification is required.
- Required next actions:
  1. Validate RLS with production-path credentials:
  - Test with `anon` key + real app user JWT/session (member vs non-member).
  - Confirm non-member cannot read/insert/update across messaging tables.
  2. Verify realtime publication from dashboard/SQL metadata:
  - Confirm `public.dm_messages` and `public.main_messages` are enabled in realtime publication.
  - Re-run member/non-member realtime tests in production-like path.
  3. Fix mark-read clock skew risk (still valid regardless environment):
  - Set `last_read_at` using DB time (`now()`) or authoritative message cursor (`max(created_at)` seen), not app-server wall clock.
  4. Keep local/production report separation:
  - Track local dev validation separately from deployed backend validation to avoid mixed conclusions.

## Cleanup Performed
- Deleted all temporary `verify_*@example.com` Supabase auth users created during this verification.
- Deleted all inserted marker rows (`VERIF_NON_MEMBER_*`, realtime markers, unread test rows) and temporary unread test threads/members.
