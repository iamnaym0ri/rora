-- =====================================================================
-- 2026-07-12 — Variant Layer Phase 2: Canonical Configuration Database Core
-- =====================================================================
-- doc_key: variant_layer_phase_02_config_core_report
-- Blueprint: docs/blueprint.md v3 §9.2, §11, §12, §13.1, §7.3–7.4
-- Decisions: docs/variant-layer/DECISIONS.md D-011, D-014, D-018, D-019
--
-- WHAT THIS BUILDS (behaviorally dormant transaction core)
-- --------------------------------------------------------
--   * verse_configs              — one canonical config row per eligible Verse
--   * verse_config_revisions     — immutable, append-only revision history
--   * verse_events               — immutable, append-only event outbox
--   * event_consumer_cursors     — durable cursors (mutable; no consumer yet)
--   * variant_config_canonical_json(jsonb) / variant_config_hash(jsonb)
--       — deterministic canonical JSON + sha256, byte-identical to the Node
--         canonicalizer in verseArch/configCore/canonicalJson.js (D-018 §8)
--   * apply_verse_config_mutation / apply_verse_config_init /
--     apply_verse_config_rollback — SECURITY DEFINER, service-role-only RPCs
--     that are the ONLY canonical writers (D-019 ordering, atomic, idempotent)
--
-- WHAT THIS DOES NOT DO
-- ---------------------
--   * No backfill / no canonical rows for the 16 modern self-verses.
--   * No rows for the 9 PINNED_LEGACY verses (D-015) or 4 predefined (D-017).
--   * No resolver, no effective_hash computation (Phase 3), no cutover of the
--     legacy admin-config PATCH (Phase 3). effective_hash stays NULL (D-018).
--
-- REPOSITORY-TRUTH DEVIATION (see report §Deviations, DECISIONS D-018/D-019 note)
-- ----------------------------------------------------------------------------
--   The blueprint describes verse_id as a UUID PK. Live truth: `verses` has NO
--   uuid — its PK is `id integer` and the universal verse-scoped FK target is
--   `verses.verse_id integer` (UNIQUE). Config Core therefore keys by
--   `verse_id bigint` with a real FK to verses(verse_id), matching the newest
--   convention (verse_owner_audit_events, self_verse_*). Actor/updated ids are
--   bigint (users = rora.id integer); recipe_instance_id is uuid.
--
-- IDENTITY TYPES (verified against Rora Vault/00 Generated/database-schema.md)
--   verses.verse_id .............. integer  UNIQUE  (verse coordinate; FK target)
--   rora.id ...................... integer  (user identity; actor_id/updated_by)
--   verse_recipe_instances.id .... uuid     (recipe_instance_id)
--
-- FOREIGN-KEY DELETION BEHAVIOR (brief §6.1)
--   Verse lifecycle is soft-delete (status = archived/deleted); the recon found
--   no hard verse-delete path. To guarantee revision/event history can never be
--   silently erased by a cascade, ALL Config Core FKs to verses/verse_configs
--   use ON DELETE RESTRICT. A real hard purge would need an explicit, approved
--   path that deliberately handles history — never a silent cascade.
--
-- APPLY / ENVIRONMENT
--   This SQL is forward-only and idempotent (safe to re-run). It is authored
--   for and PROVEN on an ephemeral, non-production PostgreSQL (embedded-postgres
--   18.4) by backend-logic/tests/variantLayerConfigCorePgProof.mjs. It has NOT
--   been applied to production. Applying to a live/prod DB requires explicit
--   product-owner authorization (blueprint §0.4.3, brief §16).
--   Prereqs (present in Supabase; created by the proof harness for tests):
--     - roles anon, authenticated, service_role
--     - table verses(verse_id) UNIQUE
--   Then: NOTIFY pgrst, 'reload schema';
--
-- ROLLBACK (brand-new, additive objects — full reverse):
--   DROP FUNCTION IF EXISTS apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb);
--   DROP FUNCTION IF EXISTS apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb);
--   DROP FUNCTION IF EXISTS apply_verse_config_init(bigint,text,bigint,jsonb,text,jsonb,text,text,jsonb);
--   DROP FUNCTION IF EXISTS variant_config_apply_core(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb);
--   DROP FUNCTION IF EXISTS variant_config_hash(jsonb);
--   DROP FUNCTION IF EXISTS variant_config_canonical_json(jsonb);
--   DROP FUNCTION IF EXISTS variant_config_escape_string(text);
--   DROP FUNCTION IF EXISTS variant_config_rate_backstop_per_minute();
--   DROP TABLE IF EXISTS event_consumer_cursors;
--   DROP TABLE IF EXISTS verse_events;
--   DROP TABLE IF EXISTS verse_config_revisions;
--   DROP TABLE IF EXISTS verse_configs;
-- =====================================================================

-- ─────────────────────────────────────────────────────────────────────
-- 0. Deterministic canonical JSON + config_hash (D-018)
--    MUST stay byte-identical to verseArch/configCore/canonicalJson.js.
-- ─────────────────────────────────────────────────────────────────────

-- Escape one string exactly like the Node escapeString():
--   \  -> \\ ,  " -> \" , C0 controls: \b \t \n \f \r shorthand, other
--   controls (0x01-0x1f) -> lowercase \u00xx, everything else raw UTF-8.
--   (U+0000 cannot exist in Postgres text/jsonb and is rejected at Node L0.)
CREATE OR REPLACE FUNCTION variant_config_escape_string(s text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog
AS $$
DECLARE
  out_text text;
  cp int;
BEGIN
  -- Backslash first, then quote.
  out_text := replace(s, '\', '\\');
  out_text := replace(out_text, '"', '\"');
  -- Shorthand controls.
  out_text := replace(out_text, chr(8),  '\b');
  out_text := replace(out_text, chr(9),  '\t');
  out_text := replace(out_text, chr(10), '\n');
  out_text := replace(out_text, chr(12), '\f');
  out_text := replace(out_text, chr(13), '\r');
  -- Remaining C0 controls -> \u00xx (skip the 5 shorthand + 0 which cannot occur).
  FOR cp IN 1..31 LOOP
    IF cp NOT IN (8, 9, 10, 12, 13) THEN
      out_text := replace(out_text, chr(cp), '\u' || lpad(to_hex(cp), 4, '0'));
    END IF;
  END LOOP;
  RETURN '"' || out_text || '"';
END;
$$;

-- Recursive canonical serializer. Object keys sorted by UTF-8 byte order
-- (COLLATE "C"); arrays keep order; integers only (non-integers rejected).
CREATE OR REPLACE FUNCTION variant_config_canonical_json(v jsonb)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog, public
AS $$
DECLARE
  t     text := jsonb_typeof(v);
  parts text[];
  elem  jsonb;
  k     text;
  n_txt text;
  n_num numeric;
BEGIN
  IF v IS NULL OR t = 'null' THEN
    RETURN 'null';
  ELSIF t = 'boolean' THEN
    RETURN CASE WHEN v = 'true'::jsonb THEN 'true' ELSE 'false' END;
  ELSIF t = 'number' THEN
    n_txt := v #>> '{}';
    IF n_txt ~ '^-?[0-9]+$' THEN
      RETURN n_txt;
    END IF;
    n_num := n_txt::numeric;
    IF n_num = trunc(n_num) THEN
      RETURN trunc(n_num)::text;  -- normalizes 1.0 / 1e2 -> integer text
    END IF;
    RAISE EXCEPTION 'non-integer number is not a supported config value: %', n_txt
      USING ERRCODE = 'VL004';
  ELSIF t = 'string' THEN
    RETURN public.variant_config_escape_string(v #>> '{}');
  ELSIF t = 'array' THEN
    SELECT array_agg(public.variant_config_canonical_json(e) ORDER BY ord)
      INTO parts
      FROM jsonb_array_elements(v) WITH ORDINALITY AS a(e, ord);
    RETURN '[' || COALESCE(array_to_string(parts, ','), '') || ']';
  ELSIF t = 'object' THEN
    SELECT array_agg(
             public.variant_config_escape_string(kv.key) || ':' ||
             public.variant_config_canonical_json(kv.value)
             ORDER BY kv.key COLLATE "C")
      INTO parts
      FROM jsonb_each(v) AS kv;
    RETURN '{' || COALESCE(array_to_string(parts, ','), '') || '}';
  END IF;
  RAISE EXCEPTION 'unsupported jsonb type %', t USING ERRCODE = 'VL004';
END;
$$;

-- config_hash: sha256 hex over the canonical string (built-in sha256, PG11+).
CREATE OR REPLACE FUNCTION variant_config_hash(v jsonb)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, public
AS $$
  SELECT encode(sha256(convert_to(public.variant_config_canonical_json(v), 'UTF8')), 'hex');
$$;

-- Centralized DB rate backstop (revisions per verse per minute). This is the
-- DB safety net BEHIND the Node primary limiter — it only stops runaway
-- revision creation if Node protection fails. Override via CREATE OR REPLACE.
CREATE OR REPLACE FUNCTION variant_config_rate_backstop_per_minute()
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$ SELECT 60 $$;

-- ─────────────────────────────────────────────────────────────────────
-- 1. verse_configs — canonical config, one row per eligible Verse
-- ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS verse_configs (
  verse_id         bigint       PRIMARY KEY
                   REFERENCES verses (verse_id) ON DELETE RESTRICT,
  schema_version   integer      NOT NULL,
  config           jsonb        NOT NULL,
  config_revision  bigint       NOT NULL DEFAULT 1,   -- monotonic per verse, starts at 1
  config_hash      text         NOT NULL,             -- sha256 canonical(config) (D-018)
  effective_hash   text         NULL,                 -- Phase 3 resolver output; NULL until then (D-018)
  config_authority text         NOT NULL DEFAULT 'legacy'
                   CHECK (config_authority IN ('legacy', 'canonical')),
  updated_by       bigint       NULL,                 -- rora.id; NULL for system migration
  updated_at       timestamptz  NOT NULL DEFAULT now(),

  CONSTRAINT verse_configs_schema_version_chk CHECK (schema_version >= 1),
  CONSTRAINT verse_configs_revision_chk       CHECK (config_revision >= 1),
  CONSTRAINT verse_configs_hash_chk           CHECK (length(config_hash) = 64)
);

COMMENT ON TABLE verse_configs IS
  'Variant Layer canonical Verse configuration (Phase 2). One row per eligible self-verse. config_authority=canonical means every write goes through Config Core RPCs; PINNED_LEGACY/predefined verses get NO row. effective_hash is NULL until Phase 3 (D-018).';

-- ─────────────────────────────────────────────────────────────────────
-- 2. verse_config_revisions — immutable, append-only history
-- ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS verse_config_revisions (
  id                    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  verse_id              bigint      NOT NULL
                        REFERENCES verse_configs (verse_id) ON DELETE RESTRICT,
  revision              bigint      NOT NULL,
  parent_revision       bigint      NULL,
  actor_type            text        NOT NULL
                        CHECK (actor_type IN ('owner','administrator','moderator','system')),
  actor_id              bigint      NULL,
  mutation_class        text        NOT NULL
                        CHECK (mutation_class IN
                          ('instant','previewed','transactional','approval_required','migration')),
  touched_paths         text[]      NOT NULL DEFAULT '{}',
  patch                 jsonb       NOT NULL DEFAULT '{}'::jsonb,
  before_config         jsonb       NULL,              -- NULL only at genesis (revision 1)
  after_config          jsonb       NOT NULL,
  before_config_hash    text        NULL,              -- NULL only where no previous config (D-018)
  after_config_hash     text        NOT NULL,
  impact                jsonb       NULL,              -- bounded impact snapshot; never raw private content
  side_effect_class     text        NOT NULL
                        CHECK (side_effect_class IN ('none','compensable','irreversible')),
  rollback_of           bigint      NULL,              -- revision number this forward-rollback restores
  idempotency_key       text        NULL,
  idempotency_fingerprint text      NULL,
  created_at            timestamptz NOT NULL DEFAULT now(),

  -- Reserved approval columns (§12.4) — unused/nullable in Phase 2.
  proposed_by           bigint      NULL,
  base_revision         bigint      NULL,
  approval_status       text        NULL,
  approved_by           bigint      NULL,

  CONSTRAINT verse_config_revisions_unique_rev UNIQUE (verse_id, revision),
  CONSTRAINT verse_config_revisions_after_hash_chk CHECK (length(after_config_hash) = 64),
  CONSTRAINT verse_config_revisions_before_hash_chk
    CHECK (before_config_hash IS NULL OR length(before_config_hash) = 64)
);

-- Unique idempotency per (verse, key) where key is present.
CREATE UNIQUE INDEX IF NOT EXISTS verse_config_revisions_idem_uidx
  ON verse_config_revisions (verse_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

COMMENT ON TABLE verse_config_revisions IS
  'Immutable append-only Config Core revision history (Phase 2). UPDATE/DELETE rejected by trigger. Rollback is a NEW forward revision with rollback_of set. Approval columns reserved/unused (§12.4).';

-- ─────────────────────────────────────────────────────────────────────
-- 3. verse_events — immutable, append-only outbox
-- ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS verse_events (
  id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_version      integer     NOT NULL DEFAULT 1,
  verse_id           bigint      NOT NULL
                     REFERENCES verses (verse_id) ON DELETE RESTRICT,
  recipe_key         text        NULL,
  recipe_instance_id uuid        NULL,
  actor_type         text        NULL,
  actor_id           bigint      NULL,
  event_type         text        NOT NULL,
  subject_type       text        NULL,
  subject_id         text        NULL,
  privacy_class      text        NOT NULL
                     CHECK (privacy_class IN ('internal','member_visible','owner_visible')),
  config_revision    bigint      NULL,
  payload            jsonb       NOT NULL DEFAULT '{}'::jsonb,   -- bounded metadata only; never raw content
  occurred_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS verse_events_verse_idx
  ON verse_events (verse_id, id);
CREATE INDEX IF NOT EXISTS verse_events_type_idx
  ON verse_events (event_type, id);

COMMENT ON TABLE verse_events IS
  'Immutable append-only Config Core event outbox (Phase 2). Inserted transactionally with mutations. UPDATE/DELETE rejected by trigger. verse_id and config_revision are transaction-assigned, never trusted from caller payloads (D-019). No downstream delivery/consumer in Phase 2.';

-- ─────────────────────────────────────────────────────────────────────
-- 4. event_consumer_cursors — durable cursors (mutable; no consumer yet)
-- ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS event_consumer_cursors (
  consumer_name text        PRIMARY KEY,
  last_event_id bigint      NOT NULL DEFAULT 0,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE event_consumer_cursors IS
  'Durable event-consumer cursors (Phase 2 foundation). Mutable because cursors advance. No consumer is built in Phase 2.';

-- ─────────────────────────────────────────────────────────────────────
-- 5. Append-only triggers (reject UPDATE and DELETE)
-- ─────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION variant_config_reject_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  RAISE EXCEPTION 'append_only: % is not permitted on % (Config Core history is immutable)',
    TG_OP, TG_TABLE_NAME
    USING ERRCODE = 'VL099';
END;
$$;

DROP TRIGGER IF EXISTS verse_config_revisions_append_only ON verse_config_revisions;
CREATE TRIGGER verse_config_revisions_append_only
  BEFORE UPDATE OR DELETE ON verse_config_revisions
  FOR EACH ROW EXECUTE FUNCTION variant_config_reject_mutation();

DROP TRIGGER IF EXISTS verse_events_append_only ON verse_events;
CREATE TRIGGER verse_events_append_only
  BEFORE UPDATE OR DELETE ON verse_events
  FOR EACH ROW EXECUTE FUNCTION variant_config_reject_mutation();

-- ─────────────────────────────────────────────────────────────────────
-- 6. Row-Level Security — deny-all by default (no policies)
--    anon/authenticated get NO access; the SECURITY DEFINER RPCs (owned by a
--    superuser) are the only writers and bypass RLS. Belt-and-suspenders with
--    the grant revocations below.
-- ─────────────────────────────────────────────────────────────────────
ALTER TABLE verse_configs           ENABLE ROW LEVEL SECURITY;
ALTER TABLE verse_config_revisions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE verse_events            ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_consumer_cursors  ENABLE ROW LEVEL SECURITY;
ALTER TABLE verse_configs           FORCE ROW LEVEL SECURITY;
ALTER TABLE verse_config_revisions  FORCE ROW LEVEL SECURITY;
ALTER TABLE verse_events            FORCE ROW LEVEL SECURITY;
ALTER TABLE event_consumer_cursors  FORCE ROW LEVEL SECURITY;

-- ─────────────────────────────────────────────────────────────────────
-- 7. Table grants — revoke client access (guarded by role existence)
--    Supabase's ALTER DEFAULT PRIVILEGES auto-GRANTs the API roles full DML on
--    every new public table, so `REVOKE ALL FROM PUBLIC` alone is NOT enough —
--    the explicit per-role default grants must be revoked by role.
--      * anon/authenticated  -> NO access at all (RLS deny-all + revoke ALL).
--      * service_role (backend) -> SELECT ONLY. Config Core's model is "the
--        SECURITY DEFINER RPCs are the only writers; the backend READS via the
--        service-role client" (verseArch/configCore/configCoreModel.js). So keep
--        SELECT for reads but strip INSERT/UPDATE/DELETE/TRUNCATE so no config,
--        revision, or event row can be written outside the canonical RPC path.
-- ─────────────────────────────────────────────────────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON verse_configs, verse_config_revisions, verse_events, event_consumer_cursors FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON verse_configs, verse_config_revisions, verse_events, event_consumer_cursors FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON verse_configs, verse_config_revisions, verse_events, event_consumer_cursors FROM service_role';
  END IF;
END;
$$;

-- =====================================================================
-- 8. Config Core write RPCs
-- =====================================================================
-- variant_config_apply_core is the single internal writer shared by the
-- mutation and rollback wrappers. It is NOT granted to service_role; only the
-- SECURITY DEFINER wrappers (executing as the owner) may call it, so it can
-- never be invoked directly by a client OR by the backend service role.

CREATE OR REPLACE FUNCTION variant_config_apply_core(
  p_verse_id                bigint,
  p_expected_revision       bigint,
  p_actor_type              text,
  p_actor_id                bigint,
  p_mutation_class          text,
  p_patch                   jsonb,
  p_after_config            jsonb,
  p_after_config_hash       text,
  p_touched_paths           text[],
  p_impact                  jsonb,
  p_side_effect_class       text,
  p_idempotency_key         text,
  p_idempotency_fingerprint text,
  p_rollback_of             bigint,
  p_events                  jsonb
)
RETURNS TABLE (revision bigint, replayed boolean)
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_existing      public.verse_config_revisions%ROWTYPE;
  v_cfg           public.verse_configs%ROWTYPE;
  v_recent        integer;
  v_new_rev       bigint;
  v_computed_hash text;
  v_recipe_key    text;
  ev              jsonb;
BEGIN
  -- (0) defensive enum validation -> typed errors (not raw CHECK violations)
  IF p_actor_type NOT IN ('owner','administrator','moderator','system') THEN
    RAISE EXCEPTION 'invalid actor_type' USING ERRCODE = 'VL004';
  END IF;
  IF p_mutation_class NOT IN ('instant','previewed','transactional','approval_required','migration') THEN
    RAISE EXCEPTION 'invalid mutation_class' USING ERRCODE = 'VL007';
  END IF;
  IF p_side_effect_class NOT IN ('none','compensable','irreversible') THEN
    RAISE EXCEPTION 'invalid side_effect_class' USING ERRCODE = 'VL008';
  END IF;

  -- (1) IDEMPOTENCY LOOKUP FIRST (D-019 rule 5) — before CAS, before locking.
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing
      FROM public.verse_config_revisions
      WHERE verse_id = p_verse_id AND idempotency_key = p_idempotency_key
      LIMIT 1;
    IF FOUND THEN
      -- Same key must mean same actor AND same fingerprint, else conflict.
      IF v_existing.idempotency_fingerprint IS DISTINCT FROM p_idempotency_fingerprint
         OR v_existing.actor_type IS DISTINCT FROM p_actor_type
         OR v_existing.actor_id  IS DISTINCT FROM p_actor_id THEN
        RAISE EXCEPTION 'idempotency conflict' USING ERRCODE = 'VL003';
      END IF;
      -- Identical replay: original revision, replayed=true, NO writes/events.
      -- Works even if the verse has since advanced (D-019 rule 9) because we
      -- return before any CAS check.
      revision := v_existing.revision;
      replayed := true;
      RETURN NEXT;
      RETURN;
    END IF;
  END IF;

  -- (2) Lock + read the current config row (D-019 rule 3).
  SELECT * INTO v_cfg
    FROM public.verse_configs
    WHERE verse_id = p_verse_id
    FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'verse config not found' USING ERRCODE = 'VL010';
  END IF;

  -- (3) Authority must be canonical.
  IF v_cfg.config_authority <> 'canonical' THEN
    RAISE EXCEPTION 'authority violation' USING ERRCODE = 'VL002';
  END IF;

  -- (4) DB rate backstop (behind Node). Replays already returned above, so a
  -- legitimate idempotent retry is never rate-limited here.
  SELECT count(*) INTO v_recent
    FROM public.verse_config_revisions
    WHERE verse_id = p_verse_id
      AND created_at > now() - interval '1 minute';
  IF v_recent >= public.variant_config_rate_backstop_per_minute() THEN
    RAISE EXCEPTION 'rate limited' USING ERRCODE = 'VL009';
  END IF;

  -- (5) CAS: expected revision must equal current (D-019 rule 10).
  IF p_expected_revision <> v_cfg.config_revision THEN
    RAISE EXCEPTION 'stale revision' USING ERRCODE = 'VL001';
  END IF;

  -- (6) Verify the after-config hash IN THE DATABASE (authority + cross-check
  --     of the Node canonicalizer). before_config/before_config_hash come from
  --     the LOCKED row, never from the caller (D-019 rule 4/11).
  v_computed_hash := public.variant_config_hash(p_after_config);
  IF v_computed_hash <> p_after_config_hash THEN
    RAISE EXCEPTION 'after_config_hash mismatch' USING ERRCODE = 'VL015';
  END IF;

  -- (7) Identity immutability outside migration class (blueprint §9.1).
  IF p_mutation_class <> 'migration'
     AND (p_after_config -> 'identity') IS DISTINCT FROM (v_cfg.config -> 'identity') THEN
    RAISE EXCEPTION 'identity change requires migration class' USING ERRCODE = 'VL004';
  END IF;

  -- (8) rollback_of must reference a real revision of THIS verse.
  --     (alias the table: `revision` also names an OUT column of this function)
  IF p_rollback_of IS NOT NULL THEN
    PERFORM 1 FROM public.verse_config_revisions r
      WHERE r.verse_id = p_verse_id AND r.revision = p_rollback_of;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'invalid rollback target' USING ERRCODE = 'VL014';
    END IF;
  END IF;

  v_new_rev    := v_cfg.config_revision + 1;
  v_recipe_key := p_after_config #>> '{identity,recipeKey}';

  -- (9) Update canonical config (effective_hash untouched -> stays as-is/NULL).
  UPDATE public.verse_configs
    SET config          = p_after_config,
        config_hash     = p_after_config_hash,
        config_revision = v_new_rev,
        schema_version  = (p_after_config ->> 'schemaVersion')::int,
        updated_by      = p_actor_id,
        updated_at      = now()
    WHERE verse_id = p_verse_id;

  -- (10) Exactly one immutable revision row.
  INSERT INTO public.verse_config_revisions (
    verse_id, revision, parent_revision, actor_type, actor_id, mutation_class,
    touched_paths, patch, before_config, after_config, before_config_hash,
    after_config_hash, impact, side_effect_class, rollback_of,
    idempotency_key, idempotency_fingerprint
  ) VALUES (
    p_verse_id, v_new_rev, v_cfg.config_revision, p_actor_type, p_actor_id, p_mutation_class,
    COALESCE(p_touched_paths, '{}'), COALESCE(p_patch, '{}'::jsonb),
    v_cfg.config, p_after_config, v_cfg.config_hash,
    p_after_config_hash, p_impact, p_side_effect_class, p_rollback_of,
    p_idempotency_key, p_idempotency_fingerprint
  );

  -- (11) Event rows — verse_id and config_revision are TRANSACTION-ASSIGNED
  --      (D-019 rule 14), never trusted from the descriptor.
  IF p_events IS NOT NULL AND jsonb_typeof(p_events) = 'array' THEN
    FOR ev IN SELECT * FROM jsonb_array_elements(p_events) LOOP
      INSERT INTO public.verse_events (
        event_version, verse_id, recipe_key, actor_type, actor_id,
        event_type, subject_type, subject_id, privacy_class, config_revision, payload
      ) VALUES (
        1, p_verse_id, v_recipe_key, p_actor_type, p_actor_id,
        ev ->> 'eventType', ev ->> 'subjectType', ev ->> 'subjectId',
        COALESCE(ev ->> 'privacyClass', 'internal'), v_new_rev,
        COALESCE(ev -> 'payload', '{}'::jsonb)
      );
    END LOOP;
  END IF;

  revision := v_new_rev;
  replayed := false;
  RETURN NEXT;
END;
$$;

-- ── Public wrapper: apply_verse_config_mutation ──────────────────────
CREATE OR REPLACE FUNCTION apply_verse_config_mutation(
  p_verse_id                bigint,
  p_expected_revision       bigint,
  p_actor_type              text,
  p_actor_id                bigint,
  p_mutation_class          text,
  p_patch                   jsonb,
  p_after_config            jsonb,
  p_after_config_hash       text,
  p_touched_paths           text[],
  p_impact                  jsonb,
  p_side_effect_class       text,
  p_idempotency_key         text,
  p_idempotency_fingerprint text,
  p_rollback_of             bigint,
  p_events                  jsonb
)
RETURNS TABLE (revision bigint, replayed boolean)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT * FROM public.variant_config_apply_core(
    p_verse_id, p_expected_revision, p_actor_type, p_actor_id, p_mutation_class,
    p_patch, p_after_config, p_after_config_hash, p_touched_paths, p_impact,
    p_side_effect_class, p_idempotency_key, p_idempotency_fingerprint,
    p_rollback_of, p_events);
$$;

-- ── Public wrapper: apply_verse_config_rollback ──────────────────────
-- Server-verified: the restored config comes from the STORED target revision
-- (never the caller). Rollback is a NEW forward revision with rollback_of set.
CREATE OR REPLACE FUNCTION apply_verse_config_rollback(
  p_verse_id                bigint,
  p_expected_revision       bigint,
  p_actor_type              text,
  p_actor_id                bigint,
  p_target_revision         bigint,
  p_side_effect_class       text,
  p_idempotency_key         text,
  p_impact                  jsonb,
  p_idempotency_fingerprint text,
  p_events                  jsonb
)
RETURNS TABLE (revision bigint, replayed boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_target       public.verse_config_revisions%ROWTYPE;
BEGIN
  -- Target must belong to THIS verse and exist (server-verified).
  -- (alias the table: `revision` also names an OUT column of this function)
  SELECT r.* INTO v_target
    FROM public.verse_config_revisions r
    WHERE r.verse_id = p_verse_id AND r.revision = p_target_revision
    LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid rollback target' USING ERRCODE = 'VL014';
  END IF;

  -- Restore the target's stored after_config through the canonical core. The
  -- after_config_hash is recomputed/verified by the core; touched_paths is the
  -- whole document (''), mutation_class is transactional (config-restoring).
  RETURN QUERY SELECT * FROM public.variant_config_apply_core(
    p_verse_id,
    p_expected_revision,
    p_actor_type,
    p_actor_id,
    'transactional',
    jsonb_build_object('rollbackTo', p_target_revision),
    v_target.after_config,
    v_target.after_config_hash,
    ARRAY['']::text[],
    p_impact,
    p_side_effect_class,
    p_idempotency_key,
    p_idempotency_fingerprint,
    p_target_revision,     -- rollback_of
    p_events);
END;
$$;

-- ── Public: apply_verse_config_init (genesis / revision 1) ────────────
-- Atomic revision-1 initialization for Phase 3 backfill / Phase 10 creation.
-- Verse must already exist, must NOT be predefined, must have a recipe
-- identity, and must have NO existing config row. Authority becomes canonical
-- only on successful commit.
CREATE OR REPLACE FUNCTION apply_verse_config_init(
  p_verse_id                bigint,
  p_actor_type              text,
  p_actor_id                bigint,
  p_config                  jsonb,
  p_config_hash             text,
  p_impact                  jsonb,
  p_idempotency_key         text,
  p_idempotency_fingerprint text,
  p_events                  jsonb
)
RETURNS TABLE (revision bigint, replayed boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_verse         public.verses%ROWTYPE;
  v_existing_rev  public.verse_config_revisions%ROWTYPE;
  v_computed_hash text;
  v_recipe_key    text;
  ev              jsonb;
BEGIN
  -- Recipe identity is required (invalid_recipe_identity, not a silent guess).
  v_recipe_key := p_config #>> '{identity,recipeKey}';
  IF v_recipe_key IS NULL OR length(trim(v_recipe_key)) = 0 THEN
    RAISE EXCEPTION 'missing recipe identity' USING ERRCODE = 'VL013';
  END IF;

  -- Verse must exist and must NOT be predefined (D-017).
  SELECT * INTO v_verse FROM public.verses WHERE verse_id = p_verse_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'verse not found' USING ERRCODE = 'VL010';
  END IF;
  IF v_verse.is_predefined IS TRUE OR v_verse.owner_user_id IS NULL THEN
    RAISE EXCEPTION 'predefined verses are not allowed' USING ERRCODE = 'VL012';
  END IF;

  -- Idempotency lookup FIRST (documented semantics: identical replay).
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing_rev
      FROM public.verse_config_revisions
      WHERE verse_id = p_verse_id AND idempotency_key = p_idempotency_key
      LIMIT 1;
    IF FOUND THEN
      IF v_existing_rev.idempotency_fingerprint IS DISTINCT FROM p_idempotency_fingerprint
         OR v_existing_rev.actor_type IS DISTINCT FROM p_actor_type
         OR v_existing_rev.actor_id  IS DISTINCT FROM p_actor_id THEN
        RAISE EXCEPTION 'idempotency conflict' USING ERRCODE = 'VL003';
      END IF;
      revision := v_existing_rev.revision;
      replayed := true;
      RETURN NEXT;
      RETURN;
    END IF;
  END IF;

  -- No existing config row may exist (expected_revision = 0 semantics).
  PERFORM 1 FROM public.verse_configs WHERE verse_id = p_verse_id;
  IF FOUND THEN
    RAISE EXCEPTION 'verse already initialized' USING ERRCODE = 'VL011';
  END IF;

  -- Verify hash in the DB (authority + Node cross-check).
  v_computed_hash := public.variant_config_hash(p_config);
  IF v_computed_hash <> p_config_hash THEN
    RAISE EXCEPTION 'config_hash mismatch' USING ERRCODE = 'VL015';
  END IF;

  -- Insert config (authority becomes canonical on commit), revision 1
  -- (parent NULL, before_config/before_hash NULL = genesis), and event(s).
  INSERT INTO public.verse_configs (
    verse_id, schema_version, config, config_revision, config_hash,
    effective_hash, config_authority, updated_by, updated_at
  ) VALUES (
    p_verse_id, (p_config ->> 'schemaVersion')::int, p_config, 1, p_config_hash,
    NULL, 'canonical', p_actor_id, now()
  );

  INSERT INTO public.verse_config_revisions (
    verse_id, revision, parent_revision, actor_type, actor_id, mutation_class,
    touched_paths, patch, before_config, after_config, before_config_hash,
    after_config_hash, impact, side_effect_class, rollback_of,
    idempotency_key, idempotency_fingerprint
  ) VALUES (
    p_verse_id, 1, NULL, p_actor_type, p_actor_id, 'migration',
    ARRAY['']::text[], p_config, NULL, p_config, NULL,
    p_config_hash, p_impact, 'none', NULL,
    p_idempotency_key, p_idempotency_fingerprint
  );

  IF p_events IS NOT NULL AND jsonb_typeof(p_events) = 'array' THEN
    FOR ev IN SELECT * FROM jsonb_array_elements(p_events) LOOP
      INSERT INTO public.verse_events (
        event_version, verse_id, recipe_key, actor_type, actor_id,
        event_type, subject_type, subject_id, privacy_class, config_revision, payload
      ) VALUES (
        1, p_verse_id, v_recipe_key, p_actor_type, p_actor_id,
        ev ->> 'eventType', ev ->> 'subjectType', ev ->> 'subjectId',
        COALESCE(ev ->> 'privacyClass', 'internal'), 1,
        COALESCE(ev -> 'payload', '{}'::jsonb)
      );
    END LOOP;
  END IF;

  revision := 1;
  replayed := false;
  RETURN NEXT;
END;
$$;

-- ─────────────────────────────────────────────────────────────────────
-- 9. Function grants — revoke execute from anon/authenticated + PUBLIC;
--    grant only the three public wrappers to service_role (backend). The
--    internal core and pure/trigger helpers are granted to NOBODY (only the
--    owning/internal execution context may reach them; D-022).
-- ─────────────────────────────────────────────────────────────────────
REVOKE ALL ON FUNCTION variant_config_apply_core(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION variant_config_escape_string(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION variant_config_canonical_json(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION variant_config_hash(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION variant_config_rate_backstop_per_minute() FROM PUBLIC;
REVOKE ALL ON FUNCTION variant_config_reject_mutation() FROM PUBLIC;
REVOKE ALL ON FUNCTION apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION apply_verse_config_init(bigint,text,bigint,jsonb,text,jsonb,text,text,jsonb) FROM PUBLIC;

-- NOTE (Supabase parity): ALTER DEFAULT PRIVILEGES auto-GRANTs EXECUTE on every
-- new public function to anon/authenticated/service_role, so `REVOKE ... FROM
-- PUBLIC` above does NOT strip them. The internal writer variant_config_apply_core
-- and the helper functions must be callable by the SECURITY DEFINER wrappers /
-- trigger machinery ONLY (which execute as the owner/internal context), so their
-- explicit per-role default grants are revoked below — no client role, not even
-- the backend service_role, may invoke them directly.
DO $$
DECLARE
  core_sig text := 'variant_config_apply_core(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb)';
  helper_sigs text[] := ARRAY[
    'variant_config_escape_string(text)',
    'variant_config_canonical_json(jsonb)',
    'variant_config_hash(jsonb)',
    'variant_config_rate_backstop_per_minute()',
    'variant_config_reject_mutation()'
  ];
  helper_sig text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION apply_verse_config_init(bigint,text,bigint,jsonb,text,jsonb,text,text,jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION ' || core_sig || ' FROM anon';
    FOREACH helper_sig IN ARRAY helper_sigs LOOP
      EXECUTE 'REVOKE ALL ON FUNCTION ' || helper_sig || ' FROM anon';
    END LOOP;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION apply_verse_config_init(bigint,text,bigint,jsonb,text,jsonb,text,text,jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION ' || core_sig || ' FROM authenticated';
    FOREACH helper_sig IN ARRAY helper_sigs LOOP
      EXECUTE 'REVOKE ALL ON FUNCTION ' || helper_sig || ' FROM authenticated';
    END LOOP;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    -- service_role (backend) gets the three PUBLIC wrappers, and is explicitly
    -- STRIPPED of the internal core and helpers (Supabase default-privilege
    -- grant removed).
    EXECUTE 'GRANT EXECUTE ON FUNCTION apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION apply_verse_config_init(bigint,text,bigint,jsonb,text,jsonb,text,text,jsonb) TO service_role';
    EXECUTE 'REVOKE ALL ON FUNCTION ' || core_sig || ' FROM service_role';
    FOREACH helper_sig IN ARRAY helper_sigs LOOP
      EXECUTE 'REVOKE ALL ON FUNCTION ' || helper_sig || ' FROM service_role';
    END LOOP;
  END IF;
END;
$$;

-- Reload PostgREST's schema cache so the RPCs are callable via the API.
NOTIFY pgrst, 'reload schema';
