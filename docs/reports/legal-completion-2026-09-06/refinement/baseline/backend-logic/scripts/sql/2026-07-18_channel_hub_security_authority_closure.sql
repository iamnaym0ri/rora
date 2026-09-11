-- =====================================================================
-- 2026-07-18 — Channel Hub security / authority closure (Phase 4A-S)
-- =====================================================================
--
-- Security intent
-- ---------------
-- These five backend-owned tables contained private Resource, moderation,
-- and audit data but still carried Supabase API-role table grants with RLS
-- disabled.  They are not client data APIs: all legitimate access is routed
-- through the authenticated backend and its service-role client.
--
-- This forward-only migration establishes a deny-all client posture:
--   * RLS is ENABLED + FORCED and no table policies are retained;
--   * PUBLIC, anon, and authenticated receive no table/sequence access;
--   * service_role receives only the operations exercised by current backend
--     models (and sequence USAGE where identity/serial inserts need it);
--   * future public tables/functions/sequences created by this migration role
--     do not silently inherit Supabase's broad API-role default grants.
--
-- service_role is BYPASSRLS in Supabase.  Existing owner-owned or
-- SECURITY DEFINER functions therefore keep their normal owner execution
-- semantics under FORCE RLS.  The sole new function is a pinned-search_path,
-- SECURITY INVOKER trigger guard with no direct API/service-role EXECUTE grant.
-- There is deliberately no row DML, backfill, rewrite, or policy that exposes
-- rows to a client role.
--
-- Exact backend table operations
-- ------------------------------
-- verse_resources:           SELECT, INSERT, UPDATE (soft delete/archive)
-- verse_resource_links:      SELECT, INSERT, DELETE (placement lifecycle)
-- verse_moderation_reports:  SELECT, INSERT, UPDATE, DELETE (compensation)
-- verse_moderation_actions:  SELECT, INSERT (append-only backend surface)
-- verse_audit_events:        SELECT, INSERT (append-only backend surface)
-- =====================================================================

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- Fail loudly if the production-shaped prerequisite schema is incomplete.
-- A partially secured five-table family is not an acceptable outcome.
DO $security_prerequisites$
DECLARE
  required_table text;
BEGIN
  FOREACH required_table IN ARRAY ARRAY[
    'verse_resources',
    'verse_resource_links',
    'verse_moderation_reports',
    'verse_moderation_actions',
    'verse_audit_events',
    'verse_chat_rooms',
    'verse_chat_channels'
  ] LOOP
    IF to_regclass(format('public.%I', required_table)) IS NULL THEN
      RAISE EXCEPTION 'required protected table public.% is missing', required_table;
    END IF;
  END LOOP;
END;
$security_prerequisites$;

ALTER TABLE public.verse_resources          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_resource_links     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_moderation_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_moderation_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_audit_events       ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.verse_resources          FORCE ROW LEVEL SECURITY;
ALTER TABLE public.verse_resource_links     FORCE ROW LEVEL SECURITY;
ALTER TABLE public.verse_moderation_reports FORCE ROW LEVEL SECURITY;
ALTER TABLE public.verse_moderation_actions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.verse_audit_events       FORCE ROW LEVEL SECURITY;

-- Explicit policy posture: backend-only, deny-all for non-BYPASSRLS roles.
-- The production recon found no legitimate direct-client policy.  Removing
-- any policy present at apply/reapply time prevents drift from re-opening the
-- surface even if a table grant is later added accidentally.
DO $remove_protected_policies$
DECLARE
  policy_row record;
BEGIN
  FOR policy_row IN
    SELECT tablename, policyname
      FROM pg_policies
     WHERE schemaname = 'public'
       AND tablename = ANY (ARRAY[
         'verse_resources',
         'verse_resource_links',
         'verse_moderation_reports',
         'verse_moderation_actions',
         'verse_audit_events'
       ])
  LOOP
    EXECUTE format(
      'DROP POLICY %I ON public.%I',
      policy_row.policyname,
      policy_row.tablename
    );
  END LOOP;
END;
$remove_protected_policies$;

-- Resource channel placement is also an authority boundary.  The service
-- resolves channel -> room -> Verse before calling the model, but that check
-- and INSERT are separate PostgREST requests.  This trigger is the final,
-- atomic guard against direct backend calls and archive/attach races:
--   * every link's resource must be owned by the link Verse;
--   * a channel scope must be a positive numeric live channel;
--   * channel and room must both be active and owned by the same Verse.
-- Existing rows are not rewritten; the pre-production aggregate proof records
-- zero current mismatches and this guard applies to future INSERT/UPDATE only.
CREATE OR REPLACE FUNCTION public.enforce_verse_resource_link_authority()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $resource_link_authority$
DECLARE
  resource_verse_id bigint;
  channel_scope_id bigint;
  channel_is_bound boolean;
BEGIN
  SELECT resource.verse_id
    INTO resource_verse_id
    FROM public.verse_resources AS resource
   WHERE resource.id = NEW.resource_id;

  IF resource_verse_id IS NULL OR resource_verse_id <> NEW.verse_id THEN
    RAISE EXCEPTION 'resource placement authority mismatch'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.scope_type = 'channel' THEN
    IF NEW.scope_id IS NULL OR NEW.scope_id !~ '^[1-9][0-9]*$' THEN
      RAISE EXCEPTION 'channel placement authority mismatch'
        USING ERRCODE = '23514';
    END IF;

    BEGIN
      channel_scope_id := NEW.scope_id::bigint;
    EXCEPTION
      WHEN numeric_value_out_of_range THEN
        RAISE EXCEPTION 'channel placement authority mismatch'
          USING ERRCODE = '23514';
    END;

    SELECT true
      INTO channel_is_bound
      FROM public.verse_chat_channels AS channel_row
      JOIN public.verse_chat_rooms AS room_row
        ON room_row.id = channel_row.room_id
       AND room_row.verse_id = channel_row.verse_id
       AND room_row.status = 'active'
     WHERE channel_row.id = channel_scope_id
       AND channel_row.verse_id = NEW.verse_id
       AND channel_row.status = 'active';

    IF channel_is_bound IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'channel placement authority mismatch'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$resource_link_authority$;

REVOKE ALL ON FUNCTION public.enforce_verse_resource_link_authority() FROM PUBLIC;
DO $resource_link_authority_function_grants$
DECLARE
  api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format(
        'REVOKE ALL ON FUNCTION public.enforce_verse_resource_link_authority() FROM %I',
        api_role
      );
    END IF;
  END LOOP;
END;
$resource_link_authority_function_grants$;

DROP TRIGGER IF EXISTS verse_resource_links_authority_guard
  ON public.verse_resource_links;
CREATE TRIGGER verse_resource_links_authority_guard
BEFORE INSERT OR UPDATE ON public.verse_resource_links
FOR EACH ROW
EXECUTE FUNCTION public.enforce_verse_resource_link_authority();

-- Production recon recorded zero channel-scoped links, so this additive
-- partial index is data-safe and closes concurrent duplicate attachment for
-- the repaired scope without changing Verse-wide or adapter-scope semantics.
CREATE UNIQUE INDEX IF NOT EXISTS verse_resource_links_channel_placement_uidx
  ON public.verse_resource_links (verse_id, resource_id, scope_id)
  WHERE scope_type = 'channel';

REVOKE ALL PRIVILEGES ON TABLE
  public.verse_resources,
  public.verse_resource_links,
  public.verse_moderation_reports,
  public.verse_moderation_actions,
  public.verse_audit_events
FROM PUBLIC;

-- Supabase grants API roles explicitly through ALTER DEFAULT PRIVILEGES, so
-- revoking PUBLIC alone is insufficient.  Role guards keep a non-Supabase
-- clean install deterministic while production still receives exact grants.
DO $protected_table_grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL PRIVILEGES ON TABLE
      public.verse_resources,
      public.verse_resource_links,
      public.verse_moderation_reports,
      public.verse_moderation_actions,
      public.verse_audit_events
    FROM anon;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL PRIVILEGES ON TABLE
      public.verse_resources,
      public.verse_resource_links,
      public.verse_moderation_reports,
      public.verse_moderation_actions,
      public.verse_audit_events
    FROM authenticated;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL PRIVILEGES ON TABLE
      public.verse_resources,
      public.verse_resource_links,
      public.verse_moderation_reports,
      public.verse_moderation_actions,
      public.verse_audit_events
    FROM service_role;

    GRANT SELECT, INSERT, UPDATE
      ON TABLE public.verse_resources
      TO service_role;
    GRANT SELECT, INSERT, DELETE
      ON TABLE public.verse_resource_links
      TO service_role;
    GRANT SELECT, INSERT, UPDATE, DELETE
      ON TABLE public.verse_moderation_reports
      TO service_role;
    GRANT SELECT, INSERT
      ON TABLE public.verse_moderation_actions, public.verse_audit_events
      TO service_role;
  END IF;
END;
$protected_table_grants$;

-- Identity/serial inserts call nextval().  Harden only sequences owned by the
-- protected tables; Resource UUID defaults do not require sequence access.
DO $protected_sequence_grants$
DECLARE
  sequence_name text;
  protected_sequence text;
  api_role text;
BEGIN
  FOREACH protected_sequence IN ARRAY ARRAY[
    'verse_moderation_reports.id',
    'verse_moderation_actions.id',
    'verse_audit_events.id'
  ] LOOP
    sequence_name := pg_get_serial_sequence('public.' || split_part(protected_sequence, '.', 1), 'id');
    IF sequence_name IS NULL THEN
      CONTINUE;
    END IF;

    EXECUTE format('REVOKE ALL PRIVILEGES ON SEQUENCE %s FROM PUBLIC', sequence_name);
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL PRIVILEGES ON SEQUENCE %s FROM %I', sequence_name, api_role);
      END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE format('GRANT USAGE ON SEQUENCE %s TO service_role', sequence_name);
    END IF;
  END LOOP;
END;
$protected_sequence_grants$;

-- Harden defaults owned by the role applying this migration.  Later schema
-- additions must explicitly opt API roles into each table/function/sequence;
-- an inherited broad grant can no longer recreate this exposure class.
--
-- PostgreSQL's built-in function default grants EXECUTE to PUBLIC globally.
-- A schema-local default revoke cannot subtract that global privilege, so the
-- PUBLIC function revoke must also be global for this owner.  Existing
-- functions are untouched; future callable RPCs require an explicit grant.
ALTER DEFAULT PRIVILEGES
  REVOKE ALL PRIVILEGES ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL PRIVILEGES ON TABLES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL PRIVILEGES ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE ALL PRIVILEGES ON SEQUENCES FROM PUBLIC;

DO $harden_api_role_defaults$
DECLARE
  api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format(
        'ALTER DEFAULT PRIVILEGES REVOKE ALL PRIVILEGES ON FUNCTIONS FROM %I',
        api_role
      );
      EXECUTE format(
        'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL PRIVILEGES ON TABLES FROM %I',
        api_role
      );
      EXECUTE format(
        'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL PRIVILEGES ON FUNCTIONS FROM %I',
        api_role
      );
      EXECUTE format(
        'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL PRIVILEGES ON SEQUENCES FROM %I',
        api_role
      );
    END IF;
  END LOOP;
END;
$harden_api_role_defaults$;

COMMENT ON TABLE public.verse_resources IS
  'Backend-owned Verse resources; client roles denied by Phase 4A-S security closure.';
COMMENT ON TABLE public.verse_resource_links IS
  'Backend-owned Resource placements; client roles denied by Phase 4A-S security closure.';
COMMENT ON TABLE public.verse_moderation_reports IS
  'Backend-owned moderation reports; client roles denied by Phase 4A-S security closure.';
COMMENT ON TABLE public.verse_moderation_actions IS
  'Append-only backend moderation action ledger; SELECT/INSERT only for service_role.';
COMMENT ON TABLE public.verse_audit_events IS
  'Append-only backend audit ledger; SELECT/INSERT only for service_role.';
COMMENT ON FUNCTION public.enforce_verse_resource_link_authority() IS
  'Atomic Resource->channel->room->Verse ownership and active-state guard.';

-- Schema-only cache invalidation; delivered after commit.  No table row DML.
NOTIFY pgrst, 'reload schema';

COMMIT;
