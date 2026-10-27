-- VERSE-B6S2 CP-04 — custom role identity, atomically (iMac review SR-D55-01, SR-D55-02).
--
-- Owner decisions O7/O8 defaults; owner standing decision (25 Oct): migration
-- work pre-approved, applied ONLY at release under the owner's written grant in
-- the server's direct session. Never through the relay.
--
-- PURPOSE
--   `PUT /verses/:id/roles` changed role definitions and then, from the API,
--   read every holder (one capped query) and rewrote each holder's whole
--   metadata from that earlier read. Two defects followed:
--     · a timeout committed between the read and the rewrite was erased
--       (SR-D55-01);
--     · a holder beyond the response cap was never seen, so a held role could be
--       removed without confirmation and its id reused, silently giving the
--       unseen member the new role (SR-D55-02).
--   And an assignment that read the old definitions could land after the
--   removal and reintroduce the removed id.
--
-- WHAT CHANGES
--   1. NEW apply_verse_custom_roles_v1(p_verse_id, p_actor_user_id, p_roles,
--      p_remove_role_ids): one transaction that
--        · locks every custom-role holder row of the Verse (id order), then the
--          Verse row (the same order assignment takes: membership, then Verse);
--        · checks the actor is the canonical owner;
--        · counts holders IN THE DATABASE (no response cap);
--        · refuses ROLE_IN_USE (an unconfirmed removal with active holders),
--          ROLE_ID_HAS_HOLDERS (a new id any member still carries) and
--          REMOVE_ROLE_ID_NOT_REMOVED, writing nothing;
--        · writes governance.roles;
--        · clears ONLY the `custom_role` key of each holder of a removed role,
--          in place (`metadata - 'custom_role' || …`), so every other key of
--          the CURRENT row (a concurrent timeout, its note) is kept.
--   2. mutate_self_verse_membership_v1 (the membership write every moderation
--      action uses) is patched by exact token, refusing on drift:
--        · it reads the Verse row FOR SHARE (after its own membership lock, as
--          before), so it waits for a role change in progress and then sees it;
--        · it refuses to SET a custom role the Verse doesn't define (SQLSTATE
--          RL001 'custom_role_undefined'). Keeping an existing value, defined
--          or not, is unchanged, so a timeout on a member whose role was removed
--          still works.
--
--   3. SR-ROLES-CAS-01 (26 Oct, revision 2 turn 21; amended before this file
--      was applied anywhere): an optional 5th argument, p_expected_roles. When
--      it is given, the stored role list must still equal it (jsonb equality,
--      read under the Verse row lock) or the function returns
--      {ok:false, code:'REVISION_CONFLICT', roles:<stored>} and writes nothing.
--      The API sends it only when the client sent `expectedRolesRevision`, so
--      two saves made from the same read can't both land, and a stale list
--      can't remove a role another device added. NULL keeps the earlier
--      behaviour. The earlier draft's 4-argument signature is dropped first so
--      a call can never be ambiguous; it exists only where this file's draft
--      was applied (nowhere in production).
--
-- AFFECTED: verses.governance and verse_memberships.metadata, only through the
--   two functions, only when an owner changes roles. No table, column,
--   constraint, grant or RLS change. No backfill: existing dangling ids stay
--   inert (they resolve to no role) and now block their own reuse.
-- LOCKS: row locks only (holder rows, one Verse row) for the duration of one
--   role change.
-- COMPATIBILITY: the API calls apply_verse_custom_roles_v1 when present and
--   falls back to its own paged, current-row path when absent (an API deployed
--   before this migration). The patched RPC keeps its signature and grants.
-- VERIFY (owner-run, read-only): apply_verse_custom_roles_v1(bigint, bigint,
--   jsonb, text[], jsonb) is the only overload, with EXECUTE for service_role only; pg_get_functiondef(mutate_self_verse_membership_v1)
--   contains `FOR SHARE` and `custom_role_undefined`.
-- ROLLBACK: B6S2_2026-10-26_verse_custom_role_identity.rollback.sql drops the
--   new function and restores the two RPC tokens. No data to restore: the
--   function writes only what an owner asked for.
-- SENSITIVITY: patches a SECURITY DEFINER function on an authority path (member
--   moderation). Pre-approved; named for the owner's grant.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ── 2: the membership write refuses an undefined custom role ─────────────────
DO $patch$
DECLARE
  def text;
  check_block constant text := $chk$
  -- VERSE-B6S2: a custom role may only be SET to one the Verse defines now.
  IF NULLIF(lower(btrim(COALESCE(p_metadata ->> 'custom_role', ''))), '') IS NOT NULL
     AND NULLIF(lower(btrim(COALESCE(p_metadata ->> 'custom_role', ''))), '')
         IS DISTINCT FROM NULLIF(lower(btrim(COALESCE(v_membership.metadata ->> 'custom_role', ''))), '')
     AND NOT EXISTS (
       SELECT 1 FROM jsonb_array_elements(
         CASE WHEN jsonb_typeof(v_verse.governance -> 'roles') = 'array' THEN v_verse.governance -> 'roles' ELSE '[]'::jsonb END
       ) AS r(role)
        WHERE lower(btrim(COALESCE(r.role ->> 'id', ''))) = lower(btrim(p_metadata ->> 'custom_role'))
     ) THEN
    RAISE EXCEPTION USING ERRCODE = 'RL001', MESSAGE = 'custom_role_undefined';
  END IF;
  IF v_next_status = 'active' THEN$chk$;
  t1_old constant text := 'SELECT * INTO v_verse FROM public.verses WHERE verse_id = v_membership.verse_id;';
  t1_new constant text := 'SELECT * INTO v_verse FROM public.verses WHERE verse_id = v_membership.verse_id FOR SHARE;';
  t2_old constant text := E'\n  IF v_next_status = ''active'' THEN';
BEGIN
  IF (SELECT count(*) FROM pg_proc WHERE proname = 'mutate_self_verse_membership_v1' AND pronamespace = 'public'::regnamespace) <> 1 THEN
    RAISE EXCEPTION 'custom-role drift: expected exactly one mutate_self_verse_membership_v1';
  END IF;
  SELECT pg_get_functiondef(oid) INTO def FROM pg_proc WHERE proname = 'mutate_self_verse_membership_v1' AND pronamespace = 'public'::regnamespace;
  IF position('custom_role_undefined' IN def) > 0 THEN
    RETURN; -- already applied
  END IF;
  IF (length(def) - length(replace(def, t1_old, ''))) / length(t1_old) <> 1
     OR (length(def) - length(replace(def, t2_old, ''))) / length(t2_old) <> 1 THEN
    RAISE EXCEPTION 'custom-role drift: mutate_self_verse_membership_v1 does not carry the expected tokens';
  END IF;
  def := replace(def, t1_old, t1_new);
  def := replace(def, t2_old, E'\n' || check_block);
  EXECUTE def;
END
$patch$;

-- ── 1: role definitions and their holders, in one transaction ────────────────
-- The draft signature (no p_expected_roles), if a draft of this file was applied.
DROP FUNCTION IF EXISTS public.apply_verse_custom_roles_v1(bigint, bigint, jsonb, text[]);
CREATE OR REPLACE FUNCTION public.apply_verse_custom_roles_v1(
  p_verse_id bigint,
  p_actor_user_id bigint,
  p_roles jsonb,
  p_remove_role_ids text[] DEFAULT '{}'::text[],
  p_expected_roles jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_verse public.verses%ROWTYPE;
  v_before jsonb;
  v_before_ids text[];
  v_next_ids text[];
  v_removed text[];
  v_created text[];
  v_confirmed text[];
  v_not_removed text[];
  v_in_use jsonb;
  v_retired jsonb;
  v_cleared jsonb;
BEGIN
  IF p_verse_id IS NULL OR p_verse_id <= 0 OR p_actor_user_id IS NULL OR p_actor_user_id <= 0
     OR jsonb_typeof(p_roles) IS DISTINCT FROM 'array' OR jsonb_array_length(p_roles) > 8
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_roles) r(role)
                 WHERE jsonb_typeof(r.role) <> 'object' OR COALESCE(r.role ->> 'id', '') !~ '^[a-z][a-z0-9_]{0,31}$')
     OR (SELECT count(DISTINCT r.role ->> 'id') FROM jsonb_array_elements(p_roles) r(role)) <> jsonb_array_length(p_roles) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid role definitions';
  END IF;

  -- Holder rows first, in id order, then the Verse: the order an assignment
  -- (mutate_self_verse_membership_v1: membership, then Verse) takes.
  PERFORM 1 FROM public.verse_memberships m
   WHERE m.verse_id = p_verse_id AND NULLIF(btrim(COALESCE(m.metadata ->> 'custom_role', '')), '') IS NOT NULL
   ORDER BY m.id FOR UPDATE;
  SELECT * INTO v_verse FROM public.verses WHERE verse_id = p_verse_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'verse not found';
  END IF;
  IF v_verse.owner_user_id IS DISTINCT FROM p_actor_user_id THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'only the owner changes role definitions';
  END IF;

  v_before := CASE WHEN jsonb_typeof(v_verse.governance -> 'roles') = 'array' THEN v_verse.governance -> 'roles' ELSE '[]'::jsonb END;
  -- SR-ROLES-CAS-01: compare-and-set against the list the caller read.
  IF p_expected_roles IS NOT NULL AND v_before IS DISTINCT FROM p_expected_roles THEN
    RETURN jsonb_build_object('ok', false, 'code', 'REVISION_CONFLICT', 'roles', v_before);
  END IF;
  v_before_ids := ARRAY(SELECT lower(r.role ->> 'id') FROM jsonb_array_elements(v_before) r(role) WHERE r.role ->> 'id' IS NOT NULL);
  v_next_ids := ARRAY(SELECT lower(r.role ->> 'id') FROM jsonb_array_elements(p_roles) r(role));
  v_removed := ARRAY(SELECT unnest(v_before_ids) EXCEPT SELECT unnest(v_next_ids));
  v_created := ARRAY(SELECT unnest(v_next_ids) EXCEPT SELECT unnest(v_before_ids));
  v_confirmed := ARRAY(SELECT DISTINCT lower(btrim(x)) FROM unnest(COALESCE(p_remove_role_ids, '{}'::text[])) x WHERE btrim(COALESCE(x, '')) <> '');

  v_not_removed := ARRAY(SELECT unnest(v_confirmed) EXCEPT SELECT unnest(v_removed));
  IF cardinality(v_not_removed) > 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'REMOVE_ROLE_ID_NOT_REMOVED', 'roleIds', to_jsonb(v_not_removed));
  END IF;

  -- Counted here, inside the transaction, over every row: no page, no cap.
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', h.id, 'label', COALESCE(
           (SELECT r.role ->> 'label' FROM jsonb_array_elements(v_before) r(role) WHERE lower(r.role ->> 'id') = h.id LIMIT 1), h.id),
           'holderCount', h.n) ORDER BY h.id), '[]'::jsonb)
    INTO v_in_use
    FROM (SELECT lower(m.metadata ->> 'custom_role') AS id, count(*)::int AS n
            FROM public.verse_memberships m
           WHERE m.verse_id = p_verse_id AND m.status = 'active'
             AND lower(m.metadata ->> 'custom_role') = ANY (v_removed)
             AND NOT (lower(m.metadata ->> 'custom_role') = ANY (v_confirmed))
           GROUP BY 1) h;
  IF jsonb_array_length(v_in_use) > 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ROLE_IN_USE', 'roles', v_in_use);
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', h.id, 'holderCount', h.n) ORDER BY h.id), '[]'::jsonb)
    INTO v_retired
    FROM (SELECT lower(m.metadata ->> 'custom_role') AS id, count(*)::int AS n
            FROM public.verse_memberships m
           WHERE m.verse_id = p_verse_id AND lower(m.metadata ->> 'custom_role') = ANY (v_created)
           GROUP BY 1) h;
  IF jsonb_array_length(v_retired) > 0 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'ROLE_ID_HAS_HOLDERS', 'roles', v_retired);
  END IF;

  UPDATE public.verses
     SET governance = COALESCE(governance, '{}'::jsonb) || jsonb_build_object('roles', p_roles)
   WHERE verse_id = p_verse_id;

  -- Only the matching key of the CURRENT row; any other key stays as it is now.
  WITH cleared AS (
    UPDATE public.verse_memberships m
       SET metadata = (m.metadata - 'custom_role') || jsonb_build_object(
             'custom_role_previous', lower(m.metadata ->> 'custom_role'),
             'role_changed_by', p_actor_user_id,
             'role_changed_at', to_jsonb(clock_timestamp()))
     WHERE m.verse_id = p_verse_id AND lower(m.metadata ->> 'custom_role') = ANY (v_removed)
    RETURNING lower(m.metadata ->> 'custom_role_previous') AS id
  )
  SELECT COALESCE(jsonb_object_agg(c.id, c.n), '{}'::jsonb) INTO v_cleared
    FROM (SELECT id, count(*)::int AS n FROM cleared GROUP BY id) c;

  RETURN jsonb_build_object('ok', true, 'roles', p_roles, 'removedRoleIds', to_jsonb(v_removed),
    'clearedHolders', v_cleared, 'before', v_before);
END;
$function$;

REVOKE ALL ON FUNCTION public.apply_verse_custom_roles_v1(bigint, bigint, jsonb, text[], jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_verse_custom_roles_v1(bigint, bigint, jsonb, text[], jsonb) TO service_role;

COMMIT;
