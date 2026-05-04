-- Migration 058: Self-Verse Rebuild Phase 2 — Instance-Native Identity Coordinate
--
-- Mirror of supabase/migrations/20260425000058_verse_sub_accounts_instance_identity.sql
-- See that file for the full spec. This copy preserves the dual-tree convention
-- used by earlier migrations in `backend-logic/migrations/`.

BEGIN;

ALTER TABLE public.verse_sub_accounts
  ADD COLUMN IF NOT EXISTS verse_id BIGINT NULL
  REFERENCES public.verses(verse_id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_verse_sub_accounts_verse_id
  ON public.verse_sub_accounts (verse_id);

UPDATE public.verse_sub_accounts vsa
   SET verse_id = vm.verse_id
  FROM public.verse_memberships vm
 WHERE vm.subaccount_id = vsa.id
   AND vsa.verse_id IS NULL
   AND vm.verse_id IS NOT NULL;

UPDATE public.verse_sub_accounts vsa
   SET verse_id = v.verse_id
  FROM public.verses v
 WHERE vsa.verse_id IS NULL
   AND v.is_predefined = true
   AND LOWER(v.slug) = LOWER(vsa.versetype);

DO $$
DECLARE
  con_name TEXT;
BEGIN
  SELECT c.conname
    INTO con_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
   WHERE n.nspname = 'public'
     AND t.relname = 'verse_sub_accounts'
     AND c.contype = 'u'
     AND (
       SELECT array_agg(att.attname ORDER BY att.attname)
         FROM unnest(c.conkey) AS k(attnum)
         JOIN pg_attribute att ON att.attrelid = c.conrelid AND att.attnum = k.attnum
     ) = ARRAY['user_id', 'versetype']::name[]
   LIMIT 1;

  IF con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.verse_sub_accounts DROP CONSTRAINT %I', con_name);
  END IF;
END $$;

DO $$
DECLARE
  idx_name TEXT;
BEGIN
  SELECT i.relname
    INTO idx_name
    FROM pg_index x
    JOIN pg_class i ON i.oid = x.indexrelid
    JOIN pg_class t ON t.oid = x.indrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
   WHERE n.nspname = 'public'
     AND t.relname = 'verse_sub_accounts'
     AND x.indisunique = true
     AND NOT x.indisprimary
     AND (
       SELECT array_agg(att.attname ORDER BY att.attname)
         FROM unnest(x.indkey) WITH ORDINALITY AS k(attnum, ord)
         JOIN pg_attribute att ON att.attrelid = x.indrelid AND att.attnum = k.attnum
     ) = ARRAY['user_id', 'versetype']::name[]
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint c
        WHERE c.conindid = x.indexrelid
     )
   LIMIT 1;

  IF idx_name IS NOT NULL THEN
    EXECUTE format('DROP INDEX public.%I', idx_name);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS verse_sub_accounts_user_verse_uniq
  ON public.verse_sub_accounts (user_id, verse_id)
  WHERE verse_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS verse_sub_accounts_user_versetype_legacy_uniq
  ON public.verse_sub_accounts (user_id, versetype)
  WHERE verse_id IS NULL;

COMMIT;
