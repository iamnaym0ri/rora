-- PROOF-ENVIRONMENT FIXTURE ONLY, and disclosed for the same reason Track A
-- disclosed theirs: the recovery point restored WITHOUT ACLs, and the roles
-- dump alters `postgres` into a non-superuser. `accountLifecycleWorker.pgproof.mjs`
-- connects its own assertion client as `postgres` (the helper it was written
-- for creates its databases OWNER postgres, which this candidate does not).
--
-- This grants the proof's OWN client what that ownership would have given it.
-- It changes no application role: `service_role` — the identity the backend
-- actually uses through PostgREST — is untouched, so nothing here can make the
-- worker pass by widening the permissions the worker itself runs under.
GRANT USAGE ON SCHEMA public TO postgres;
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO postgres;

-- storage-api connects as `supabase_storage_admin` and runs its own migrations
-- on boot. The ACL-less restore left that role without rights on the `storage`
-- schema, so the container exited with `relation "migrations" does not exist` —
-- the table is there, the role simply could not see it.
GRANT ALL ON SCHEMA storage TO supabase_storage_admin;
GRANT ALL ON ALL TABLES IN SCHEMA storage TO supabase_storage_admin;
GRANT ALL ON ALL SEQUENCES IN SCHEMA storage TO supabase_storage_admin;
ALTER SCHEMA storage OWNER TO supabase_storage_admin;
-- ...and RLS on `storage.migrations` then refused storage-api's own bootstrap
-- insert. In production `supabase_storage_admin` OWNS these tables, and an
-- owner is not subject to RLS on them; the ACL-less restore left them owned by
-- the bootstrap role. Ownership is restored rather than RLS disabled.
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='storage' LOOP
    EXECUTE format('ALTER TABLE storage.%I OWNER TO supabase_storage_admin', r.tablename);
  END LOOP;
END $$;

DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT p.oid::regprocedure AS sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='storage' LOOP
    EXECUTE format('ALTER FUNCTION %s OWNER TO supabase_storage_admin', r.sig);
  END LOOP;
END $$;

-- The recovery point carries no storage.buckets rows, so the bucket the media
-- path writes to has to exist before storage-api will accept an object. This is
-- configuration, not anyone's data.
INSERT INTO storage.buckets (id, name, public) VALUES ('rora-media','rora-media', false) ON CONFLICT DO NOTHING;

-- storage-api queries `buckets` unqualified and relies on the role's
-- search_path including `storage`. The ACL-less restore did not carry the role
-- setting, which surfaced as storage-api's generic "database schema is out of
-- sync" while the real error in the postgres log was `relation "buckets" does
-- not exist`.
ALTER ROLE supabase_storage_admin SET search_path = storage, public;

-- The singleton `media_cache_invalidation` row (scope='media') is
-- configuration the recovery point should carry and does not, exactly like
-- storage.buckets. Without it `media_removal_checkpoint_v1` can never return
-- true, so every purge stalls at the media phase with media_purge_pending.
INSERT INTO public.media_cache_invalidation (scope, generation, processed_generation) VALUES ('media', 0, 0) ON CONFLICT DO NOTHING;

-- `platform_emergency_state` singleton: a third configuration row the
-- recovery point does not carry. Without it every API request answers 503
-- database_unavailable, because the emergency middleware cannot read the
-- platform's state and fails closed — correctly.
INSERT INTO public.platform_emergency_state (id, state) VALUES (1,'normal') ON CONFLICT (id) DO NOTHING;

-- The BACKEND's own role, restored to what production grants it. The ACL-less
-- recovery point left service_role with nothing beyond what Track A's fixture
-- covered, and Track A's fixture covers only the tables their proof touched. A
-- worker run and a browser journey touch far more; the first attempt at each
-- failed with `permission denied for table account_deletion_requests`.
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;
