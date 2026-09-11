-- =====================================================================
-- 2026-06-16 — Hearth GA Pins + Drops (Hybrid Club Phase 4)
-- =====================================================================
--
-- Background
-- ----------
-- Phase 4 ships Hearth as a GA-quality recipe. The existing generic channel
-- pin model is channel/message-shaped and the main post composer is broader
-- than Hearth's "drop something small into the room" contract, so this phase
-- adds narrow Hearth adapters:
--
--   * verse_hearth_drops — member-authored soft drops (note/link)
--   * verse_hearth_pins  — one host-pinned room focus targeting a prompt
--                          response, presence trace, or Hearth drop
--
-- This phase adds NO Cadence/Scheduler, archive, streak, or Verse Resources
-- tables. See docs/parkingLot.md "Phase 4 — Hearth GA".
--
-- Repo-native types:
--   verses.verse_id .................. bigint
--   verse_sub_accounts.id ............ bigint
--   verse_recipe_instances.id ........ uuid
--
-- Apply order
-- -----------
-- 1. Apply via Supabase SQL editor or psql against backend .env credentials.
-- 2. Reload PostgREST schema cache if needed:
--      NOTIFY pgrst, 'reload schema';
--
-- Rollback
-- --------
--   DROP TABLE IF EXISTS verse_hearth_pins;
--   DROP TABLE IF EXISTS verse_hearth_drops;
-- =====================================================================

CREATE TABLE IF NOT EXISTS verse_hearth_drops (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  verse_id           bigint      NOT NULL,
  recipe_instance_id uuid        NULL,
  subaccount_id      bigint      NOT NULL,
  kind               text        NOT NULL DEFAULT 'note',
  body               text        NULL,
  url                text        NULL,
  status             text        NOT NULL DEFAULT 'visible',
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT verse_hearth_drops_kind_chk
    CHECK (kind IN ('note','link')),
  CONSTRAINT verse_hearth_drops_status_chk
    CHECK (status IN ('visible','hidden','deleted')),
  CONSTRAINT verse_hearth_drops_content_chk
    CHECK (
      (kind = 'note' AND body IS NOT NULL AND length(trim(body)) > 0)
      OR
      (kind = 'link' AND url IS NOT NULL AND length(trim(url)) > 0)
    )
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = 'verse_recipe_instances')
     AND NOT EXISTS (SELECT 1 FROM information_schema.table_constraints
            WHERE constraint_name = 'verse_hearth_drops_recipe_instance_fk')
  THEN
    ALTER TABLE verse_hearth_drops
      ADD CONSTRAINT verse_hearth_drops_recipe_instance_fk
      FOREIGN KEY (recipe_instance_id) REFERENCES verse_recipe_instances (id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS verse_hearth_drops_verse_created_idx
  ON verse_hearth_drops (verse_id, created_at DESC);
CREATE INDEX IF NOT EXISTS verse_hearth_drops_verse_status_idx
  ON verse_hearth_drops (verse_id, status);
CREATE INDEX IF NOT EXISTS verse_hearth_drops_subaccount_idx
  ON verse_hearth_drops (subaccount_id);
CREATE INDEX IF NOT EXISTS verse_hearth_drops_recipe_idx
  ON verse_hearth_drops (recipe_instance_id);

CREATE TABLE IF NOT EXISTS verse_hearth_pins (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  verse_id           bigint      NOT NULL,
  recipe_instance_id uuid        NULL,
  target_type        text        NOT NULL,
  target_id          uuid        NOT NULL,
  label              text        NULL,
  status             text        NOT NULL DEFAULT 'active',
  created_by         bigint      NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  unpinned_by        bigint      NULL,
  unpinned_at        timestamptz NULL,
  CONSTRAINT verse_hearth_pins_target_type_chk
    CHECK (target_type IN ('prompt_response','presence_trace','hearth_drop')),
  CONSTRAINT verse_hearth_pins_status_chk
    CHECK (status IN ('active','removed'))
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = 'verse_recipe_instances')
     AND NOT EXISTS (SELECT 1 FROM information_schema.table_constraints
            WHERE constraint_name = 'verse_hearth_pins_recipe_instance_fk')
  THEN
    ALTER TABLE verse_hearth_pins
      ADD CONSTRAINT verse_hearth_pins_recipe_instance_fk
      FOREIGN KEY (recipe_instance_id) REFERENCES verse_recipe_instances (id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS verse_hearth_pins_verse_status_idx
  ON verse_hearth_pins (verse_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS verse_hearth_pins_target_idx
  ON verse_hearth_pins (verse_id, target_type, target_id);
CREATE INDEX IF NOT EXISTS verse_hearth_pins_recipe_idx
  ON verse_hearth_pins (recipe_instance_id);
