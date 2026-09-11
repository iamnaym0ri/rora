-- Command Panel V2, Phase 7.1 — the `system_settings` RLS repair.
--
-- WHAT WAS WRONG, MEASURED LIVE ON 2026-08-20 BEFORE THIS ARTIFACT WAS WRITTEN:
--
--   relrowsecurity      = false
--   relforcerowsecurity = false
--   relacl              = {postgres=arwdDxtm/postgres, anon=arwdDxtm/postgres,
--                          authenticated=arwdDxtm/postgres, service_role=arwdDxtm/postgres}
--
-- `arwdDxtm` is every privilege there is. With RLS off, a table grant IS the
-- whole gate, so the `anon` role — the role PostgREST assumes for a request
-- carrying nothing but the public browser key — could SELECT, INSERT, UPDATE
-- and DELETE this table. That was proven from outside the database, not
-- inferred from the grant table: an unauthenticated
-- `GET /rest/v1/system_settings` returned HTTP 200 with all four rows.
--
-- WHY IT MATTERS MORE THAN A SETTINGS TABLE SOUNDS. The four live keys are
-- `signup_mode`, `waitlist_url`, `backer_claim_mode` and `email_sender_mode`.
-- `getSetting` reads the database on EVERY call by design, so a write here is
-- the active platform value on the next request with no deploy and no cache to
-- wait out. An anonymous browser could therefore close signups platform-wide,
-- or repoint `waitlist_url` at a domain it controls and have the product send
-- its own visitors there.
--
-- ── WHAT WOULD BREAK: NOTHING. RECON, NOT ASSERTION ────────────────────────
--
--   * the ONLY consumer is `backend-logic/roraArch/contracts/systemSettings.js`,
--     through `shared/db.js`, which fails startup unless SUPABASE_SERVICE_ROLE_KEY
--     is present (the dev anon fallback is gated on NODE_ENV !== production AND
--     an explicit ALLOW_SUPABASE_ANON_FALLBACK=1);
--   * `service_role` has rolbypassrls = true, so RLS cannot refuse the backend;
--   * no database function, view or trigger references the table;
--   * it is NOT in the `supabase_realtime` publication (that publication holds
--     five tables, none of them this one), so no browser subscription drops;
--   * the admin portal has no supabase-js dependency at all — it reaches these
--     values over the backend's own `/portal` HTTP API;
--   * `rora-frontend`'s single browser Supabase client never names this table,
--     and `rora-landing` / `rora-waitlist` / `embed-worker` have no client.
--
-- ── THE POSTURE, AND WHY THIS ONE ─────────────────────────────────────────
--
-- Identical to every table this program created (verse_operational_events,
-- verse_operational_rollups, verse_service_bindings, …): RLS ENABLED, ZERO
-- POLICIES, explicit narrow `service_role` grants, `anon` and `authenticated`
-- holding NOTHING. Zero policies is the load-bearing half — with RLS on and no
-- policy, every non-BYPASSRLS role is refused every row, so the grant becomes
-- belt without suspenders rather than the gate itself.
--
-- FORCE is deliberately NOT set. The program's own tables carry
-- relforcerowsecurity = false; `event_consumer_cursors` is the one table that
-- forces, and it is not this program's. Matching the majority shape keeps the
-- fleet describable by one sentence.
--
-- REFERENCES/TRIGGER/TRUNCATE go too. They are not needed by anything and a
-- TRUNCATE grant with RLS enabled is a real hole: RLS does not filter TRUNCATE.
--
-- ── SCOPE ─────────────────────────────────────────────────────────────────
--
-- ONE TABLE. The accompanying survey found 35 OTHER public tables in exactly
-- this posture. They are REPORTED, not repaired: §3.4 of the brief authorizes
-- the named object and nothing else, and several of those tables have live
-- rows and consumers this phase has not read.
--
-- Idempotency: ENABLE ROW LEVEL SECURITY is a no-op when already enabled;
-- REVOKE of a privilege not held is a no-op; GRANT of a privilege already held
-- is a no-op. A catalog read-back after execution is still mandatory.

begin;

-- ── 1. The gate ────────────────────────────────────────────────────────────
alter table public.system_settings enable row level security;

-- ── 2. Remove the API roles entirely ───────────────────────────────────────
-- Ordered after the gate on purpose: if this transaction were to fail between
-- the two statements it would leave the table MORE closed, never less.
revoke all privileges on table public.system_settings from anon;
revoke all privileges on table public.system_settings from authenticated;

-- ── 3. The backend keeps exactly what it performs ──────────────────────────
-- `systemSettings.js` does `select … eq(key)` and `upsert(onConflict:key)`.
-- An upsert is INSERT + UPDATE. DELETE is granted because a settings row is
-- operator state that an operator must be able to retract — the same reasoning
-- Phase 3 used for verse_operational_rollups. No REFERENCES, TRIGGER or
-- TRUNCATE: nothing performs them.
--
-- REVOKE FIRST. service_role inherited `arwdDxtm` from the same blanket default
-- privilege that gave anon everything, so granting the four without revoking
-- would leave TRUNCATE and TRIGGER in place and the posture would NOT match the
-- program's own tables (`verse_operational_rollups` reads `service_role=arwd`).
-- A migration whose verification says "narrow grants" while the catalog says
-- `arwdDxtm` is the kind of gap this program's read-back step exists to catch —
-- and it caught this one, on the first apply.
revoke all privileges on table public.system_settings from service_role;
grant select, insert, update, delete on table public.system_settings to service_role;

-- ── 4. No policies ─────────────────────────────────────────────────────────
-- Intentionally none. Anything that needs a row goes through the backend, which
-- is BYPASSRLS. A policy here would be the beginning of a second authorization
-- model beside the one the product already has.

comment on table public.system_settings is
  'Operator-controlled platform runtime toggles. RLS enabled with ZERO policies and service_role grants only: reachable through the backend service-role client, never from a browser. Repaired 2026-08-20 after anon was found holding full DML with RLS disabled.';

-- ── 5. PostgREST ───────────────────────────────────────────────────────────
-- 5b's lesson. PostgREST caches privileges as well as schema; without this the
-- repaired posture would take effect only at the next unrelated reload, and the
-- outside-in proof below would report a false pass.
notify pgrst, 'reload schema';

commit;
