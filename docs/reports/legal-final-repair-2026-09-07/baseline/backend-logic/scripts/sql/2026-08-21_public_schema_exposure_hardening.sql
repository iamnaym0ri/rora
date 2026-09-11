-- =====================================================================
-- Hardening Pass — public-schema exposure repair (L1, plus three findings)
-- =====================================================================
--
-- Closes the 35 browser-writable tables 7.1 §A4 surveyed but was not
-- authorized to repair, plus three exposures found during this pass's consumer
-- recon that are NOT in that list and are more open than anything in it.
--
-- Posture is 7.1's, unchanged and for the same reasons: RLS ENABLED, ZERO
-- POLICIES, explicit narrow `service_role` grants, `anon` and `authenticated`
-- holding NOTHING. Zero policies is the load-bearing half — with RLS on and no
-- policy every non-BYPASSRLS role is refused every row, so the grant becomes
-- belt without suspenders rather than the gate itself.
--
-- FORCE is deliberately NOT set, matching every table this program created.
-- All 36 tables below are owned by `postgres`, and an owner bypasses RLS when
-- FORCE is off — which is what keeps the `postgres`-role consumers working
-- (the Python embed worker, aestheticBuilder, and the connect-pg-simple
-- session store all connect via DATABASE_URL as `postgres`).
--
-- TRUNCATE/TRIGGER/REFERENCES are revoked along with everything else and are
-- NOT re-granted. RLS DOES NOT FILTER TRUNCATE, so a TRUNCATE grant with RLS
-- enabled is a real hole. Nothing in the repository truncates any of these.
--
-- ── WHAT WOULD BREAK: NOTHING. RECON, NOT ASSERTION ────────────────────────
--
-- Measured for all 36 tables, the view and the seven functions:
--   * ZERO anon/authenticated consumers. Every consumer connects as
--     `service_role` (backend-logic/shared/db.js) or `postgres` (DATABASE_URL);
--     both are rolbypassrls = true.
--   * NONE is in a realtime publication. `supabase_realtime` holds exactly five
--     tables — connector_activity, dm_messages, friend_activity_events,
--     main_messages, user_verse_activity_events — and none of these is one, so
--     no browser subscription drops.
--   * NO browser client names any of them. `rora-frontend` has exactly one
--     Supabase client and its three consumers subscribe only to those five
--     realtime tables. rora-landing, rora-waitlist, embed-worker,
--     rora-admin-portal and aestheticBuilder have no supabase-js dependency.
--     backend-logic/priv-portal-dist/ is a built browser bundle and contains
--     no Supabase client and no anon key.
--
-- Idempotency: ENABLE ROW LEVEL SECURITY is a no-op when already enabled;
-- REVOKE of a privilege not held is a no-op; GRANT of a privilege already held
-- is a no-op; DROP POLICY IF EXISTS and ALTER VIEW SET are both repeatable.
-- A catalog read-back and an OUTSIDE-IN probe after execution are still
-- mandatory — a grants-table read is not evidence for an authorization change.

begin;

-- ── 1. The 35 EXPOSED tables, plus agent_docs ──────────────────────────────
--
-- The array IS the authorization list: 35 names from
-- `auditPublicSchemaExposure.mjs` (EXPOSED class, measured 2026-08-21), plus
-- `agent_docs`, which the survey classes as POLICY_GATED and which is in fact
-- the most open object in the schema. See section 2.
--
-- The loop is mechanical so that 36 tables cannot hide a typo across 144
-- hand-written statements. ENABLE precedes REVOKE on purpose: run
-- statement-by-statement outside a transaction, that ordering can only ever
-- leave a table MORE closed, never less.

do $$
declare
  t text;
  targets text[] := array[
    -- the 35, alphabetical
    'appeal_events',
    'bug_report_comments',
    'bug_report_events',
    'bug_reports',
    'call_events',
    'call_webhook_events',
    'feedback_responses',
    'session',
    'verse_aesthetic_builder_runs',
    'verse_aesthetics_seed',
    'verse_ambient_state',
    'verse_cadence_runs',
    'verse_cadences',
    'verse_canonical_similarity_snapshots',
    'verse_classification_tripwire',
    'verse_embedding_jobs',
    'verse_explore_engagement_tripwire',
    'verse_feed_impressions',
    'verse_feed_post_features',
    'verse_feed_score_tripwire',
    'verse_global_stats_daily',
    'verse_hearth_drops',
    'verse_hearth_pins',
    'verse_metadata',
    'verse_open_hours_featured_responses',
    'verse_open_hours_streaks',
    'verse_pair_stats_daily',
    'verse_presence_traces',
    'verse_prompt_response_reactions',
    'verse_prompt_responses',
    'verse_prompts',
    'verse_resource_import_runs',
    'verse_seed_embedding_jobs',
    'verse_taste_update_tripwire',
    'verse_tracker_tripwire',
    -- the 36th: see section 2
    'agent_docs'
  ];
begin
  foreach t in array targets loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all privileges on table public.%I from anon', t);
    execute format('revoke all privileges on table public.%I from authenticated', t);
    -- REVOKE BEFORE GRANT. 7.1's first apply granted without revoking, so
    -- service_role kept the arwdDxtm it inherited from the same blanket default
    -- that gave anon everything: the catalog said `arwdDxtm` while the prose
    -- said "narrow grants". Revoking first is what makes the posture true.
    execute format('revoke all privileges on table public.%I from service_role', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
end $$;

-- ── 2. agent_docs — a policy that says service_role and means everyone ──────
--
--   policy service_role_full_access  FOR ALL  TO public  USING (true) WITH CHECK (true)
--
-- `TO public` is every role. Measured with SET LOCAL ROLE anon inside a
-- rolled-back transaction: SELECT ALLOWED (15 rows), INSERT ALLOWED, UPDATE
-- ALLOWED. Confirmed from outside with the browser key: HTTP 206, 15 rows.
--
-- The table holds fifteen internal engineering reports (~250 KB) —
-- verse_system_v2_backend_report, phase_6_mutability_report, phase_8_report and
-- others. Any anonymous browser could read them, rewrite them, or insert new
-- ones.
--
-- This is worse than the 35. Those merely had RLS switched off, which a survey
-- catches. This one carries a policy, so the survey classes it POLICY_GATED and
-- a reader skimming the class counts it as handled.
--
-- Section 1 already revoked anon/authenticated, which alone refuses them at the
-- privilege check. The policy must go too, or the table would keep an ALL/true
-- policy for `public` and the posture would not be the zero-policy one every
-- other table in this artifact gets.
--
-- Sole repository consumer: backend-logic/scripts/phase8LaunchGate.mjs:390, a
-- read, through the service-role client.
drop policy if exists service_role_full_access on public.agent_docs;

-- ── 3. verse_builder_feature_sources — the view that launders two RLS gates ─
--
-- The only view in `public`. Owned by `postgres` (rolbypassrls = true) with
-- `security_invoker` UNSET, so it executes with the OWNER's rights and the base
-- tables' RLS is never consulted. anon and authenticated held full privileges.
--
-- Measured from outside with the browser key, before this artifact:
--   GET /rest/v1/rora_posts                    -> 200 []      (RLS works)
--   GET /rest/v1/verse_seed_assets             -> 200 []      (RLS works)
--   GET /rest/v1/verse_builder_feature_sources -> 206, content-range 0-999/5696
--
-- 5,696 rows of member-authored post text and media URLs, joined out of
-- rora_posts, served to an anonymous browser around a policy that was working.
--
-- WHY THIS BELONGS IN THIS ARTIFACT AND NOT A LATER ONE: section 1 closes
-- verse_feed_post_features, which is one of the view's two base tables. Without
-- this section that repair would be cosmetic for reads — the data would still be
-- served here, and the pass would read as complete.
--
-- BOTH halves are applied, deliberately:
--   * the REVOKE is the gate — anon and authenticated can no longer reach it;
--   * security_invoker = true is the suspenders. If a future blanket
--     `GRANT ALL ON ALL TABLES IN SCHEMA public TO anon` re-grants this view —
--     which is exactly how the schema got into this state — the view would then
--     honour each base table's RLS instead of the owner's bypass, and it would
--     return nothing rather than everything.
--
-- The backend still works: seedAssetModel.listSeedAssetFeatureSources does a
-- plain `.select("*")` through the service-role client, service_role is
-- BYPASSRLS, and it holds SELECT on all four base tables (rora_posts,
-- verse_seed_assets, verse_seed_asset_features, verse_feed_post_features).
-- PostgreSQL 17.6, so `security_invoker` is supported.
alter view public.verse_builder_feature_sources set (security_invoker = true);
revoke all privileges on table public.verse_builder_feature_sources from anon;
revoke all privileges on table public.verse_builder_feature_sources from authenticated;
revoke all privileges on table public.verse_builder_feature_sources from service_role;
grant select on table public.verse_builder_feature_sources to service_role;

-- ── 4. Seven SECURITY DEFINER functions callable by any anonymous browser ───
--
-- Owned by `postgres` (rolbypassrls = true), EXECUTE granted to anon and
-- authenticated, and they take the acting user as a PARAMETER with no
-- authorization check of any kind. create_verse_post inserts straight into
-- rora_posts with whatever p_user_id the caller supplies: an anonymous browser
-- could author a post as any user on the platform.
--
-- Proven reachable from outside without writing anything. adjust_post_counter
-- validates its column name and RAISEs before it touches a row, so calling it
-- with an invalid column executes the whole SECURITY DEFINER body and
-- guarantees no write:
--
--   POST /rest/v1/rpc/adjust_post_counter {"p_column":"__probe_not_a_column__"}
--     -> 400 {"code":"P0001","message":"Invalid counter column: __probe_not_a_column__"}
--
-- That error is the function's own; anon executed the body. And:
--
--   POST /rest/v1/rpc/get_verse_post {"p_user_id":28,"p_post_id":25}
--     -> 200 {"id":25,"text_content":"Miss Makima is the best character in…"}
--
-- while a direct GET /rest/v1/rora_posts with the same key returns []. The
-- table's RLS works; the function walks around it.
--
-- Every caller of all seven is the backend through shared/db.js (service_role)
-- or a live-proof script using the service-role key. ZERO browser callers, and
-- ZERO policy bodies reference any of them.
--
-- WHAT IS DELIBERATELY NOT REVOKED, because it would break RLS platform-wide.
-- Four sibling SECURITY DEFINER functions are the RLS model itself and are
-- invoked from inside policy bodies as the querying role, so they MUST keep
-- their anon/authenticated EXECUTE:
--     get_app_user_id()                      125 policies depend on it
--     is_active_verse_member                   1 policy
--     has_active_subaccount_for_versetype      1 policy
--     shares_active_user_created_verse         1 policy
-- Their residual membership-oracle leak is inherent to the Supabase RLS-helper
-- pattern and is reported, not repaired.
--
-- ── REVOKING FROM anon AND authenticated IS NOT ENOUGH. READ THIS BEFORE ────
-- ── EDITING THE LINES BELOW. ───────────────────────────────────────────────
--
-- The first apply of this artifact revoked EXECUTE from `anon` and
-- `authenticated` only, and the catalog agreed it had worked:
-- `information_schema.role_routine_grants` showed no anon or authenticated row
-- for any of the seven. It reported a clean pass.
--
-- The functions were still callable by an anonymous browser. PostgreSQL grants
-- EXECUTE on every new function to **PUBLIC** by default, and `PUBLIC` is not a
-- named role, so `role_routine_grants` cannot show it. `proacl` can:
--
--     create_verse_post -> {=X/postgres, postgres=X/postgres, service_role=X/postgres}
--                           ^^ the empty grantee IS `PUBLIC`, and X is EXECUTE
--
-- What caught it was the outside-in attempt, not the catalog: after the first
-- apply, an anonymous `POST /rest/v1/rpc/create_verse_post` reached the INSERT
-- and was stopped by a CHECK constraint (23514) — a DATA refusal, not a
-- PERMISSION one. The row it formed had already been assigned id 3038. Nothing
-- was written, and the bracketing rora_posts count proved it, but the path was
-- open.
--
-- Revoking PUBLIC is safe here precisely because `proacl` was read: all seven
-- carry an EXPLICIT `service_role=X`, so the backend keeps its access without
-- depending on the PUBLIC default. The four retained functions carry explicit
-- `anon=X` and `authenticated=X`, so revoking PUBLIC from the seven cannot
-- touch them.
revoke execute on function public.adjust_post_counter(p_post_id bigint, p_column text, p_delta integer) from anon, authenticated;
revoke execute on function public.create_verse_post(p_user_id integer, p_verse_subaccount_id integer, p_verse_type text, p_verse_id text, p_caption text, p_media jsonb, p_hashtags text[], p_visibility text, p_metadata jsonb, p_content_family text, p_layout_family text, p_focus_mode text, p_composition_mode text, p_video_duration_class text) from anon, authenticated;
revoke execute on function public.get_verse_post(p_user_id integer, p_post_id bigint) from anon, authenticated;
revoke execute on function public.mark_dm_thread_read(p_thread_id uuid, p_subaccount_id bigint) from anon, authenticated;
revoke execute on function public.mark_main_thread_read(p_thread_id bigint, p_user_id bigint) from anon, authenticated;
revoke execute on function public.promote_seed_asset_to_post(p_asset_id uuid, p_user_id bigint, p_verse_subaccount_id bigint, p_verse_id text, p_caption text, p_media jsonb, p_hashtags text[], p_metadata jsonb) from anon, authenticated;
revoke execute on function public.update_verse_post(p_user_id integer, p_post_id bigint, p_caption text, p_media jsonb, p_hashtags text[], p_visibility text, p_metadata jsonb, p_content_family text, p_layout_family text, p_focus_mode text, p_composition_mode text, p_video_duration_class text) from anon, authenticated;

-- The PUBLIC default, which is the one that actually mattered.
revoke execute on function public.adjust_post_counter(p_post_id bigint, p_column text, p_delta integer) from public;
grant  execute on function public.adjust_post_counter(p_post_id bigint, p_column text, p_delta integer) to service_role;
revoke execute on function public.create_verse_post(p_user_id integer, p_verse_subaccount_id integer, p_verse_type text, p_verse_id text, p_caption text, p_media jsonb, p_hashtags text[], p_visibility text, p_metadata jsonb, p_content_family text, p_layout_family text, p_focus_mode text, p_composition_mode text, p_video_duration_class text) from public;
grant  execute on function public.create_verse_post(p_user_id integer, p_verse_subaccount_id integer, p_verse_type text, p_verse_id text, p_caption text, p_media jsonb, p_hashtags text[], p_visibility text, p_metadata jsonb, p_content_family text, p_layout_family text, p_focus_mode text, p_composition_mode text, p_video_duration_class text) to service_role;
revoke execute on function public.get_verse_post(p_user_id integer, p_post_id bigint) from public;
grant  execute on function public.get_verse_post(p_user_id integer, p_post_id bigint) to service_role;
revoke execute on function public.mark_dm_thread_read(p_thread_id uuid, p_subaccount_id bigint) from public;
grant  execute on function public.mark_dm_thread_read(p_thread_id uuid, p_subaccount_id bigint) to service_role;
revoke execute on function public.mark_main_thread_read(p_thread_id bigint, p_user_id bigint) from public;
grant  execute on function public.mark_main_thread_read(p_thread_id bigint, p_user_id bigint) to service_role;
revoke execute on function public.promote_seed_asset_to_post(p_asset_id uuid, p_user_id bigint, p_verse_subaccount_id bigint, p_verse_id text, p_caption text, p_media jsonb, p_hashtags text[], p_metadata jsonb) from public;
grant  execute on function public.promote_seed_asset_to_post(p_asset_id uuid, p_user_id bigint, p_verse_subaccount_id bigint, p_verse_id text, p_caption text, p_media jsonb, p_hashtags text[], p_metadata jsonb) to service_role;
revoke execute on function public.update_verse_post(p_user_id integer, p_post_id bigint, p_caption text, p_media jsonb, p_hashtags text[], p_visibility text, p_metadata jsonb, p_content_family text, p_layout_family text, p_focus_mode text, p_composition_mode text, p_video_duration_class text) from public;
grant  execute on function public.update_verse_post(p_user_id integer, p_post_id bigint, p_caption text, p_media jsonb, p_hashtags text[], p_visibility text, p_metadata jsonb, p_content_family text, p_layout_family text, p_focus_mode text, p_composition_mode text, p_video_duration_class text) to service_role;

-- ── 5. Documentation on the two objects whose exposure was least obvious ────
comment on table public.session is
  'Express/connect-pg-simple session store. RLS enabled with ZERO policies and service_role grants only. Repaired 2026-08-21: anon previously held full DML, so an anonymous browser could rewrite a live user''s session payload (escalation) or delete every row (platform-wide logout). The signed-cookie secret prevents forging a NEW session, not rewriting an existing one. Written by connect-pg-simple as `postgres` via DATABASE_URL, which is BYPASSRLS.';

comment on table public.agent_docs is
  'Internal engineering reports. RLS enabled with ZERO policies and service_role grants only. Repaired 2026-08-21: the previous policy `service_role_full_access` was FOR ALL TO public USING (true) WITH CHECK (true) — readable AND writable by any anonymous browser despite its name.';

comment on view public.verse_builder_feature_sources is
  'Feature-source projection over verse_feed_post_features + rora_posts and verse_seed_asset_features + verse_seed_assets. security_invoker = true and service_role-only SELECT. Repaired 2026-08-21: as an owner-rights view with anon grants it served 5,696 rows of member post content around rora_posts'' working RLS.';

-- ── 6. PostgREST ───────────────────────────────────────────────────────────
-- 5b's lesson. PostgREST caches privileges as well as schema; without this the
-- repaired posture would take effect only at the next unrelated reload and the
-- outside-in proof would report a false pass.
notify pgrst, 'reload schema';

commit;
