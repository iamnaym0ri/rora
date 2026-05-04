-- Migration 058: Self-Verse Rebuild Phase 2 — Instance-Native Identity Coordinate
--
-- Replaces the template-collapsed self-verse identity seat with a true
-- instance-native coordinate `(user_id, verse_id)` on `verse_sub_accounts`.
-- Predefined verse identity is preserved by backfill; their existing rows
-- gain a `verse_id` pointer to their canonical predefined `verses` row.
--
-- Steps (single transaction):
--   1. Add nullable `verse_id` column with FK to verses(verse_id).
--   2. Index it.
--   3. Backfill from `verse_memberships.subaccount_id` first.
--   4. Backfill predefined rows by matching `versetype` to predefined `verses.slug`.
--   5. Discover and drop the legacy `(user_id, versetype)` UNIQUE constraint.
--   6. Add partial UNIQUE `(user_id, verse_id) WHERE verse_id IS NOT NULL`.
--   7. Add legacy-safety partial UNIQUE `(user_id, versetype) WHERE verse_id IS NULL`.
--
-- Reference: docs/self-verse-rebuild/phase-2/PHASE_2_MIGRATION_AND_COMPAT_PLAN.md

BEGIN;

-- 1. Add verse_id column.
ALTER TABLE public.verse_sub_accounts
  ADD COLUMN IF NOT EXISTS verse_id BIGINT NULL
  REFERENCES public.verses(verse_id) ON DELETE SET NULL;

-- 2. Index for verse_id lookups.
CREATE INDEX IF NOT EXISTS idx_verse_sub_accounts_verse_id
  ON public.verse_sub_accounts (verse_id);

-- 3. Backfill from verse_memberships first (most specific source of truth).
UPDATE public.verse_sub_accounts vsa
   SET verse_id = vm.verse_id
  FROM public.verse_memberships vm
 WHERE vm.subaccount_id = vsa.id
   AND vsa.verse_id IS NULL
   AND vm.verse_id IS NOT NULL;

-- 4. Backfill predefined rows that have no membership link by matching the
--    legacy `versetype` (template key) to the predefined verse's `slug`.
--    Predefined verses have `is_predefined = true` AND `owner_user_id IS NULL`.
UPDATE public.verse_sub_accounts vsa
   SET verse_id = v.verse_id
  FROM public.verses v
 WHERE vsa.verse_id IS NULL
   AND v.is_predefined = true
   AND LOWER(v.slug) = LOWER(vsa.versetype);

-- 5. Discover and drop the legacy `(user_id, versetype)` UNIQUE constraint
--    by introspecting pg_constraint. The constraint name is not exposed in
--    repo migrations; this DO block searches by column set.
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

-- Also drop a UNIQUE index (not constraint) on the same columns, if any.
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

-- 6. New canonical partial UNIQUE: one subaccount per (user, verse instance).
CREATE UNIQUE INDEX IF NOT EXISTS verse_sub_accounts_user_verse_uniq
  ON public.verse_sub_accounts (user_id, verse_id)
  WHERE verse_id IS NOT NULL;

-- 7. Legacy-safety partial UNIQUE: protects rows that still have NULL verse_id
--    (e.g., legacy paths that may insert without a verse_id during transition).
--    This reproduces the historical (user_id, versetype) collapse only for
--    rows that were never bound to a verse instance.
CREATE UNIQUE INDEX IF NOT EXISTS verse_sub_accounts_user_versetype_legacy_uniq
  ON public.verse_sub_accounts (user_id, versetype)
  WHERE verse_id IS NULL;

COMMIT;
