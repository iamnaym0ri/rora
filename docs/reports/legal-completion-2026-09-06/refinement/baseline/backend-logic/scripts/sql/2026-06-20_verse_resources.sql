-- =====================================================================
-- 2026-06-20 — Verse Resources R1 (Core Backend Resource Substrate)
-- =====================================================================
--
-- Background
-- ----------
-- R0 (docs/reports/platform-reconstruction/verse-resources-r0-decision-lock-report.md)
-- locked the v1 architecture as **Hybrid Resource Core + Typed Adapters**:
-- a first-class, verse-owned resource core plus a polymorphic association
-- layer. There was no prior generic resource core in the repo — this is a
-- greenfield, additive migration.
--
-- This phase (R1) adds the backend substrate only:
--
--   * verse_resources       — verse-owned reusable resource rows
--                             (link / text / file / image / pdf)
--   * verse_resource_links  — polymorphic association layer placing a
--                             resource into a scope (verse | channel),
--                             with narrow-only access_restriction
--
-- This phase adds NO Command Panel UI, NO Channel Hub runtime shelf, NO
-- Hearth/Open Hours/board/saved/share integration, NO resource moderation
-- report flow (R4), NO signed/private file access. Storage is **public-safe
-- only** (the rora-media bucket is world-readable by URL — visibility gates
-- listing/discovery, not the raw bytes). See the R1 report §9 Storage Stance.
--
-- Repo-native types (matching the Hearth GA / Open Hours precedents):
--   verses.verse_id .................. bigint   (the instance coordinate)
--   verse_sub_accounts.id ............ bigint   (subaccount / member seat id)
--   verse_memberships.user_id ........ bigint   (creator user id)
--   verse_recipe_instances.id ........ uuid     (recipe instance id)
-- So: verse_id / created_by_* are BIGINT; resource & link ids are UUID.
--
-- Migration infrastructure note
-- -----------------------------
-- This checkout has NO `backend-logic/migrations/` folder and the backend DB
-- layer disables raw SQL. The established repo workflow is a documented SQL
-- artifact under `backend-logic/scripts/sql/` applied via the Supabase SQL
-- editor (or `psql "$DATABASE_URL"`) — see the sibling
-- `2026-06-16_hearth_ga_pins_drops.sql`. This file follows that workflow and
-- is fully idempotent.
--
-- The resource model/service degrade gracefully when these tables are absent
-- (PGRST205 / 42P01 → empty reads, no-op writes, honest "tables absent"
-- responses, never a 500), so shipping the code before this SQL is applied
-- cannot break verse creation or any existing surface. Resource behavior
-- turns on the moment the tables exist.
--
-- Apply order
-- -----------
-- 1. Apply this SQL via the Supabase SQL editor (or `psql "$DATABASE_URL"`).
-- 2. No backfill required (greenfield — new tables only).
-- 3. Reload the PostgREST schema cache if needed:
--      NOTIFY pgrst, 'reload schema';
--
-- Rollback
-- --------
-- Brand-new, additive tables. To fully reverse:
--   DROP TABLE IF EXISTS verse_resource_links;
--   DROP TABLE IF EXISTS verse_resources;
-- =====================================================================

-- ─── verse_resources ─────────────────────────────────────────────────
-- One verse-owned resource. Every resource belongs to exactly one Verse
-- (verse_id NOT NULL); there is no cross-verse / user / org / global
-- resource library in v1. recipe_instance_id is nullable: resources are
-- verse-owned, not instance-owned.
CREATE TABLE IF NOT EXISTS verse_resources (
  id                       uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  verse_id                 bigint      NOT NULL,
  recipe_instance_id       uuid        NULL,

  resource_type            text        NOT NULL,
  title                    text        NOT NULL,
  description              text        NULL,
  url                      text        NULL,

  -- Storage metadata (file/image/pdf). Bytes live in the PUBLIC rora-media
  -- bucket; storage_public_url is NOT a secret. Stored now so a future
  -- signed-URL / private-bucket layer can flip private files on with no
  -- data backfill.
  storage_bucket           text        NULL,
  storage_object_key       text        NULL,
  storage_public_url       text        NULL,
  mime_type                text        NULL,
  size_bytes               bigint      NULL,
  original_filename        text        NULL,
  checksum                 text        NULL,

  created_by_user_id       bigint      NULL,   -- verse_memberships.user_id
  created_by_subaccount_id bigint      NULL,   -- verse_sub_accounts.id

  visibility               text        NOT NULL DEFAULT 'members',
  status                   text        NOT NULL DEFAULT 'active',
  moderation_status        text        NOT NULL DEFAULT 'clean',

  metadata                 jsonb       NOT NULL DEFAULT '{}'::jsonb,

  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  archived_at              timestamptz NULL,
  deleted_at               timestamptz NULL,

  CONSTRAINT verse_resources_type_chk
    CHECK (resource_type IN ('link','text','file','image','pdf')),
  CONSTRAINT verse_resources_visibility_chk
    CHECK (visibility IN ('owner_only','members','public')),
  CONSTRAINT verse_resources_status_chk
    CHECK (status IN ('active','archived','deleted')),
  CONSTRAINT verse_resources_moderation_chk
    CHECK (moderation_status IN ('clean','removed')),
  CONSTRAINT verse_resources_title_chk
    CHECK (length(trim(title)) > 0),
  -- Per-type content requirement. Text bodies live in description OR the
  -- metadata 'body' key (the service enforces non-emptiness; the DB only
  -- guarantees one of the two is present, since a CHECK over a jsonb value
  -- is awkward — see R1 report §5 Database Migration).
  CONSTRAINT verse_resources_content_chk
    CHECK (
      (resource_type = 'link'
        AND url IS NOT NULL AND length(trim(url)) > 0)
      OR (resource_type = 'text'
        AND (
          (description IS NOT NULL AND length(trim(description)) > 0)
          OR (metadata ? 'body')
        ))
      OR (resource_type IN ('file','image','pdf')
        AND storage_object_key IS NOT NULL AND length(trim(storage_object_key)) > 0)
    )
);

-- Optional FK to the (existing) recipe-instance table. ON DELETE SET NULL so
-- deleting a recipe instance never orphans/destroys a verse-owned resource.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = 'verse_recipe_instances')
     AND NOT EXISTS (SELECT 1 FROM information_schema.table_constraints
            WHERE constraint_name = 'verse_resources_recipe_instance_fk')
  THEN
    ALTER TABLE verse_resources
      ADD CONSTRAINT verse_resources_recipe_instance_fk
      FOREIGN KEY (recipe_instance_id) REFERENCES verse_recipe_instances (id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS verse_resources_verse_idx
  ON verse_resources (verse_id);
CREATE INDEX IF NOT EXISTS verse_resources_verse_status_idx
  ON verse_resources (verse_id, status);
CREATE INDEX IF NOT EXISTS verse_resources_verse_type_idx
  ON verse_resources (verse_id, resource_type);
CREATE INDEX IF NOT EXISTS verse_resources_verse_visibility_idx
  ON verse_resources (verse_id, visibility);
CREATE INDEX IF NOT EXISTS verse_resources_verse_moderation_idx
  ON verse_resources (verse_id, moderation_status);
CREATE INDEX IF NOT EXISTS verse_resources_verse_created_idx
  ON verse_resources (verse_id, created_at DESC);
CREATE INDEX IF NOT EXISTS verse_resources_recipe_idx
  ON verse_resources (recipe_instance_id);

-- ─── verse_resource_links ────────────────────────────────────────────
-- Polymorphic association layer. Places a resource into a scope. In v1 the
-- only scopes are 'verse' (scope_id IS NULL) and 'channel' (scope_id = the
-- channel id, as text to stay polymorphic for future scopes). The
-- same-verse rule (a link's verse_id must equal its resource's verse_id) is
-- enforced in the service, not the DB — scope_id is polymorphic so it cannot
-- be FK-checked.
--
-- access_restriction may only NARROW effective access, never widen it: a
-- 'members' resource linked into a 'public' channel stays members-only. NULL
-- means "inherit the resource's own visibility". Per R0, link rows are
-- HARD-DELETED on detach / scope cleanup (the resource row preserves
-- history), so there is no link-level status/tombstone column in v1.
CREATE TABLE IF NOT EXISTS verse_resource_links (
  id                       uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  verse_id                 bigint      NOT NULL,
  resource_id              uuid        NOT NULL
    REFERENCES verse_resources (id) ON DELETE CASCADE,

  scope_type               text        NOT NULL,
  scope_id                 text        NULL,

  access_restriction       text        NULL,

  label                    text        NULL,
  note                     text        NULL,
  sort_index               integer     NULL,
  pinned                   boolean     NOT NULL DEFAULT false,

  created_by_user_id       bigint      NULL,
  created_by_subaccount_id bigint      NULL,

  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT verse_resource_links_scope_type_chk
    CHECK (scope_type IN ('verse','channel')),
  CONSTRAINT verse_resource_links_access_restriction_chk
    CHECK (access_restriction IS NULL OR access_restriction IN ('owner_only','members')),
  -- verse scope → scope_id IS NULL; channel scope → scope_id present.
  CONSTRAINT verse_resource_links_scope_id_chk
    CHECK (
      (scope_type = 'verse' AND scope_id IS NULL)
      OR (scope_type = 'channel' AND scope_id IS NOT NULL AND length(trim(scope_id)) > 0)
    )
);

CREATE INDEX IF NOT EXISTS verse_resource_links_verse_idx
  ON verse_resource_links (verse_id);
CREATE INDEX IF NOT EXISTS verse_resource_links_resource_idx
  ON verse_resource_links (resource_id);
CREATE INDEX IF NOT EXISTS verse_resource_links_scope_idx
  ON verse_resource_links (verse_id, scope_type, scope_id);

-- Reload PostgREST's schema cache so the new tables are queryable via the API.
NOTIFY pgrst, 'reload schema';
