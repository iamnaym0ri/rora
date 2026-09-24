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
-- CREATE as well as USAGE, and the CREATE is not decoration: the worker proof's
-- last regression check installs a deliberately older `guard_blocked_contact_v1`
-- to show the detachment rule is what keeps a purge alive, and
-- `CREATE OR REPLACE FUNCTION public.…` as `postgres` needs CREATE on the
-- schema. Without it the proof dies at that check with a bare
-- `permission denied for schema public` and no clue which schema object it meant.
GRANT USAGE, CREATE ON SCHEMA public TO postgres;
-- CREATE on the schema is still not enough to `CREATE OR REPLACE` a function
-- that already exists: that is an OWNERSHIP check, and it fails with
-- `must be owner of function guard_blocked_contact_v1`.
--
-- The functions are owned by `supabase_admin` and are SECURITY DEFINER, which
-- is how PRODUCTION has them — more faithful than the helper this proof was
-- written for, where the database is OWNER postgres and they would run as
-- postgres. So ownership is NOT reassigned: changing the owner of a SECURITY
-- DEFINER function changes the identity it executes as, and the proof would
-- then be testing something production does not do. Membership passes the
-- ownership check while leaving every owner, and therefore every definer
-- identity, exactly as it was. `CREATE OR REPLACE` keeps the existing owner.
GRANT supabase_admin TO postgres;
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

-- storage-api uses TWO identities: `supabase_storage_admin` for its own
-- migrations, and the JWT's role (service_role here) for tenant operations —
-- `storage.search(...)` answered `permission denied for schema storage` until
-- that second role was granted. Production grants these; the ACL-less recovery
-- point carries none of them.
GRANT USAGE ON SCHEMA storage TO service_role, authenticated, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA storage TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA storage TO service_role, authenticated, anon;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA storage TO service_role;

-- `accountLifecycleWorker.pgproof.mjs` runs its own assertion client as
-- `postgres` and reads `storage.objects` directly to prove the bytes left.
GRANT USAGE ON SCHEMA storage TO postgres;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA storage TO postgres;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA storage TO postgres;
