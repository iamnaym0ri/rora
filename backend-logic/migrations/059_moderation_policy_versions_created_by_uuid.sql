-- Migration 059: Ensure moderation_policy_versions.created_by is UUID.
-- repository.createPolicyVersion writes req.privilegedActor.id (UUID string).
-- If the column type is bigint (or any non-uuid numeric/text variant), the
-- "Create policy version" flow in the admin Policy screen fails with
-- "invalid input syntax for type <type>". Same class of bug as migration 058
-- fixed for system_settings.updated_by.
--
-- This migration is idempotent and defensive: it inspects the current column
-- type and only mutates the schema when needed. Safe to run regardless of
-- whether the bug is actually present in a given environment.

DO $$
DECLARE
  current_type text;
  has_fk boolean;
BEGIN
  IF to_regclass('public.moderation_policy_versions') IS NULL THEN
    RAISE NOTICE 'moderation_policy_versions does not exist; skipping.';
    RETURN;
  END IF;

  SELECT data_type
    INTO current_type
    FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name   = 'moderation_policy_versions'
     AND column_name  = 'created_by';

  IF current_type IS NULL THEN
    RAISE NOTICE 'created_by column missing; skipping.';
    RETURN;
  END IF;

  IF current_type = 'uuid' THEN
    RAISE NOTICE 'created_by already uuid; skipping type change.';
  ELSE
    -- Drop any existing FK on created_by before changing the column type.
    PERFORM 1
      FROM pg_constraint c
      JOIN pg_class rel  ON rel.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = rel.relnamespace
     WHERE n.nspname = 'public'
       AND rel.relname = 'moderation_policy_versions'
       AND c.contype = 'f'
       AND c.conname ILIKE '%created_by%';

    IF FOUND THEN
      EXECUTE (
        SELECT format('ALTER TABLE public.moderation_policy_versions DROP CONSTRAINT %I', c.conname)
          FROM pg_constraint c
          JOIN pg_class rel  ON rel.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = rel.relnamespace
         WHERE n.nspname = 'public'
           AND rel.relname = 'moderation_policy_versions'
           AND c.contype = 'f'
           AND c.conname ILIKE '%created_by%'
         LIMIT 1
      );
    END IF;

    ALTER TABLE public.moderation_policy_versions
      ALTER COLUMN created_by DROP DEFAULT;

    ALTER TABLE public.moderation_policy_versions
      ALTER COLUMN created_by TYPE uuid USING NULL;
  END IF;

  -- Ensure the FK to privileged_accounts exists (ON DELETE SET NULL so audit
  -- rows outlive the actor account).
  SELECT EXISTS (
    SELECT 1
      FROM pg_constraint c
      JOIN pg_class rel  ON rel.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = rel.relnamespace
     WHERE n.nspname = 'public'
       AND rel.relname = 'moderation_policy_versions'
       AND c.contype = 'f'
       AND c.conname = 'moderation_policy_versions_created_by_fkey'
  ) INTO has_fk;

  IF NOT has_fk AND to_regclass('public.privileged_accounts') IS NOT NULL THEN
    ALTER TABLE public.moderation_policy_versions
      ADD CONSTRAINT moderation_policy_versions_created_by_fkey
      FOREIGN KEY (created_by)
      REFERENCES public.privileged_accounts(id)
      ON DELETE SET NULL;
  END IF;
END $$;
