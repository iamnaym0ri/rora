-- =====================================================================
-- 2026-09-02 — Aesthetic + Self-Verse Data Pipeline Reconstruction,
--              Phase 5: Tracker snapshot persistence
-- =====================================================================
--
-- WHAT IS AND IS NOT CHANGING
--
-- The Tracker's COMPUTATIONAL ENGINE IS CORRECT and is not touched by this
-- artifact. Independent recalculation against production agreed with persisted
-- state: `core` is the user's taste_emb classified against canonical seed_emb,
-- `lately` is recency-weighted recent feed-event embeddings classified the same
-- way, plus their relationship. That stays exactly as it is.
--
-- What is broken is everything around it — versioning, persistence, and refresh:
--
--   1. `acc_settings` is a shared jsonb document, and the tracker is written by
--      read-modify-write of the WHOLE document:
--          nextAcc = { ...acc, aesthetic_tracker: snapshot }
--          updateAccSettingsForSubAccId(id, nextAcc)
--      Two overlapping writers therefore lose each other's UNRELATED settings —
--      privacy flags, tracker preferences, anything else living in that blob.
--      Production telemetry showed clustered duplicate tracker recomputations,
--      so overlapping writers are not hypothetical.
--
--   2. There is no way to ask "which snapshots are stale?" without scanning
--      every subaccount's jsonb. At recon time all 21 persisted snapshots were
--      stale and 9 of 30 active Aesthetic subaccounts had none at all — and
--      finding that out required a scan.
--
--   3. `version: 2` identified the SCHEMA, so a snapshot produced by a
--      superseded algorithm was indistinguishable from a current one. Snapshots
--      carrying obsolete widget semantics all said `version: 2`.
--
-- This table fixes 1 and 2 structurally, and gives 3 a column to key on.
--
-- MIGRATION POSTURE
--
-- Additive. `acc_settings.aesthetic_tracker` is left in place and stays
-- READABLE as a bootstrap source, so nothing breaks the moment this lands. It
-- simply stops being the write target, which is what removes the clobber. The
-- reader prefers this table and falls back to the blob.
--
-- Apply:
--     psql "$DATABASE_URL" -f backend-logic/scripts/sql/2026-09-02_verse_tracker_snapshots.sql
--
-- Rollback: see the block at the foot of this file.
-- =====================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.verse_tracker_snapshots (
  subaccount_id          bigint      NOT NULL,
  verse_type             text        NOT NULL,

  -- The SHAPE of the payload. Bump when fields are added, removed or retyped.
  schema_version         integer     NOT NULL,

  -- The BEHAVIOR that produced it. Bump whenever classification, weighting,
  -- status thresholds or widget semantics change, even if the shape does not.
  -- This is the column whose absence made a stale snapshot undetectable: a row
  -- whose engine_revision is not current is stale BY DEFINITION, regardless of
  -- how recently it was written.
  engine_revision        text        NOT NULL,

  -- Monotonic per (subaccount, verse_type). The writer supplies the revision it
  -- read, and the update only lands if that is still the current one, so two
  -- overlapping refreshes cannot silently overwrite each other.
  revision               bigint      NOT NULL DEFAULT 1,

  -- Newest event folded into this snapshot. An interaction advances the
  -- watermark and marks the snapshot dirty; a refresh that has already covered
  -- that watermark can be skipped instead of duplicated.
  source_event_watermark timestamptz,

  computed_at            timestamptz NOT NULL DEFAULT now(),
  status                 text        NOT NULL,

  payload                jsonb       NOT NULL,

  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT verse_tracker_snapshots_pkey PRIMARY KEY (subaccount_id, verse_type),
  CONSTRAINT verse_tracker_snapshots_status_check
    CHECK (status IN ('forming', 'ready', 'paused'))
);

-- The staleness sweep's access path: find rows produced by a superseded engine,
-- or computed too long ago, without reading any payload.
CREATE INDEX IF NOT EXISTS verse_tracker_snapshots_staleness_idx
  ON public.verse_tracker_snapshots (verse_type, engine_revision, computed_at);

COMMENT ON TABLE public.verse_tracker_snapshots IS
  'Materialized Aesthetic Tracker snapshots. Replaces acc_settings.aesthetic_tracker as the WRITE target so tracker refreshes cannot clobber unrelated settings in that shared jsonb document. engine_revision invalidates snapshots produced by a superseded algorithm; revision is a compare-and-swap guard for overlapping refreshes.';

-- ---------------------------------------------------------------------
-- Compare-and-swap writer
-- ---------------------------------------------------------------------
--
-- Returns the stored row on success and NOTHING when the caller's expected
-- revision is stale, so a losing writer can tell the difference between "I
-- wrote" and "someone else got there first" without reading back and guessing.
--
-- p_expected_revision NULL means "insert only if absent", which is how a first
-- write races safely against another first write.
CREATE OR REPLACE FUNCTION public.verse_tracker_snapshot_put(
  p_subaccount_id          bigint,
  p_verse_type             text,
  p_schema_version         integer,
  p_engine_revision        text,
  p_status                 text,
  p_payload                jsonb,
  p_source_event_watermark timestamptz DEFAULT NULL,
  p_expected_revision      bigint      DEFAULT NULL
)
-- OUT names are prefixed because an unprefixed `subaccount_id` would be
-- ambiguous against the table's own column inside RETURNING.
RETURNS TABLE (
  out_subaccount_id bigint,
  out_verse_type    text,
  out_revision      bigint,
  out_computed_at   timestamptz
)
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_expected_revision IS NULL THEN
    -- First write. ON CONFLICT DO NOTHING means a concurrent first write simply
    -- loses and returns no row, rather than overwriting a snapshot it never saw.
    RETURN QUERY
    INSERT INTO public.verse_tracker_snapshots AS t (
      subaccount_id, verse_type, schema_version, engine_revision,
      revision, source_event_watermark, computed_at, status, payload
    )
    VALUES (
      p_subaccount_id, p_verse_type, p_schema_version, p_engine_revision,
      1, p_source_event_watermark, now(), p_status, p_payload
    )
    ON CONFLICT (subaccount_id, verse_type) DO NOTHING
    RETURNING t.subaccount_id, t.verse_type, t.revision, t.computed_at;
  ELSE
    RETURN QUERY
    UPDATE public.verse_tracker_snapshots AS t
       SET schema_version         = p_schema_version,
           engine_revision        = p_engine_revision,
           status                 = p_status,
           payload                = p_payload,
           source_event_watermark = COALESCE(p_source_event_watermark, t.source_event_watermark),
           computed_at            = now(),
           updated_at             = now(),
           revision               = t.revision + 1
     WHERE t.subaccount_id = p_subaccount_id
       AND t.verse_type    = p_verse_type
       AND t.revision      = p_expected_revision
    RETURNING t.subaccount_id, t.verse_type, t.revision, t.computed_at;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------
-- Staleness census, for the bounded rebuild sweep
-- ---------------------------------------------------------------------
--
-- Deliberately returns ids and reasons only — never payloads — so a sweep can
-- decide what to rebuild without transferring the snapshots it is replacing.
CREATE OR REPLACE FUNCTION public.verse_tracker_stale_snapshots(
  p_verse_type      text,
  p_engine_revision text,
  p_stale_before    timestamptz,
  p_limit           integer DEFAULT 25
)
RETURNS TABLE (
  subaccount_id bigint,
  revision      bigint,
  reason        text
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    t.subaccount_id,
    t.revision,
    CASE
      WHEN t.engine_revision <> p_engine_revision THEN 'engine_revision_superseded'
      ELSE 'stale'
    END AS reason
  FROM public.verse_tracker_snapshots t
  WHERE t.verse_type = p_verse_type
    AND (t.engine_revision <> p_engine_revision OR t.computed_at < p_stale_before)
  ORDER BY t.computed_at ASC
  LIMIT greatest(1, least(coalesce(p_limit, 25), 200));
$$;

-- ---------------------------------------------------------------------
-- Exposure posture
-- ---------------------------------------------------------------------
-- A tracker snapshot is one viewer's taste profile. RLS is enabled with no
-- policies and every grant is service_role only, matching the posture of the
-- other feed/taste tables (verse_feed_user_profiles, verse_feed_post_features)
-- in the 2026-08-21 hardening pass. The browser never reaches PostgREST
-- directly; the backend is the only caller.
ALTER TABLE public.verse_tracker_snapshots ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.verse_tracker_snapshots FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.verse_tracker_snapshots TO service_role;

REVOKE ALL ON FUNCTION public.verse_tracker_snapshot_put(bigint, text, integer, text, text, jsonb, timestamptz, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.verse_tracker_stale_snapshots(text, text, timestamptz, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verse_tracker_snapshot_put(bigint, text, integer, text, text, jsonb, timestamptz, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.verse_tracker_stale_snapshots(text, text, timestamptz, integer) TO service_role;

COMMIT;

-- =====================================================================
-- ROLLBACK
-- =====================================================================
-- Additive: no existing table or column was altered, and
-- acc_settings.aesthetic_tracker was left untouched and still readable, so
-- dropping this restores the prior behavior exactly.
--
-- BEGIN;
--   DROP FUNCTION IF EXISTS public.verse_tracker_stale_snapshots(text, text, timestamptz, integer);
--   DROP FUNCTION IF EXISTS public.verse_tracker_snapshot_put(bigint, text, integer, text, text, jsonb, timestamptz, bigint);
--   DROP INDEX IF EXISTS public.verse_tracker_snapshots_staleness_idx;
--   DROP TABLE IF EXISTS public.verse_tracker_snapshots;
-- COMMIT;
-- =====================================================================
