-- VERSE-B6S2 B6-2.11 S2-DEL-01 — a deleted member leaves no identity, and no
-- note text about them, in a Verse's history.
--
-- Owner standing decision (25 Oct): all migration work pre-approved. This one
-- touches ACCOUNT-DELETION semantics, so it is NAMED SEPARATELY for the owner's
-- decision at release (AGENTS.md: deletion/audit semantics). Applied ONLY at
-- release, under the owner's written grant, in the server's direct session.
--
-- PURPOSE
--   `verse_audit_events` rows written ABOUT a member carry that member in
--   `metadata`: the owner's member notes (`member.note`: target_user_id,
--   target_subaccount_id and the note's free text) and member moderation
--   (`channel_hub_member.moderated`: target ids). The deletion manifest
--   anonymises only `actor_user_id`, so after a member deletes their account
--   their ids and the owner's notes about them stayed in the owner's history.
--   This adds ONE statement to the purge: such rows keep the event (what was
--   done, when, by whom) and lose the member: their two ids and any `note`
--   text, marked `target_erased`.
--
-- POLICY CHOICE (the owner's to confirm): the note TEXT is erased, not kept
--   anonymised. A Verse owner's private note about a person is personal data
--   about that person; unlike the platform's `user_case_notes` (kept
--   anonymised so a ban can't be laundered by re-registering), it carries no
--   safety duty. If the owner prefers to keep the text, drop `'note'` from the
--   key list below.
--
-- WHAT CHANGES: public.purge_account_database_v2(bigint, uuid, jsonb, text),
--   patched from its LIVE definition by exact-token insertion before
--   `PERFORM finalize_deleted_owner_verses(uid);` (refuses on drift: exactly one
--   function, exactly one token; skipped if already present). Nothing else.
-- AFFECTED: only rows of an account being purged, inside the purge's own
--   transaction (a failure rolls the whole purge back, as before). No backfill:
--   accounts already purged are not revisited (see LIMITS).
-- LOCKS: CREATE OR REPLACE of one function (brief).
-- COMPATIBILITY: the API calls the function unchanged; no signature change.
-- VERIFY (owner-run, read-only): pg_get_functiondef of the function contains
--   `target_erased` once; its EXECUTE grants are unchanged (service_role only).
-- ROLLBACK: B6S2_2026-10-26_account_purge_verse_member_records.rollback.sql
--   removes the statement by the same token (data already scrubbed stays
--   scrubbed: erasure is not reversible).
-- LIMITS: members purged before this is applied keep their rows as they are;
--   a one-off scrub of those would be a row rewrite (sensitive) and is NOT here.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $patch$
DECLARE
  fn regprocedure;
  def text;
  token constant text := E'\n PERFORM finalize_deleted_owner_verses(uid);';
  addition constant text := E'\n -- VERSE-B6S2 S2-DEL-01: rows ABOUT the departing member (owner notes, member\n'
    || E' -- moderation) keep the event and lose the member: both ids and any note text.\n'
    || E' UPDATE verse_audit_events\n'
    || E'    SET metadata = (coalesce(metadata, ''{}''::jsonb) - ARRAY[''target_user_id'', ''target_subaccount_id'', ''note''])\n'
    || E'                   || jsonb_build_object(''target_erased'', true)\n'
    || E'  WHERE metadata->>''target_user_id'' = uid::text\n'
    || E'     OR metadata->>''target_subaccount_id'' = ANY(SELECT s::text FROM unnest(subs) AS s);';
  occurrences int;
BEGIN
  SELECT p.oid::regprocedure INTO fn FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'purge_account_database_v2'
     AND pg_get_function_identity_arguments(p.oid) = 'p_request_id bigint, p_token uuid, p_manifest jsonb, p_subject_email text';
  IF fn IS NULL OR (SELECT count(*) FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname = 'purge_account_database_v2') <> 1 THEN
    RAISE EXCEPTION 'S2-DEL-01 drift: expected exactly one purge_account_database_v2(bigint, uuid, jsonb, text)';
  END IF;
  def := pg_get_functiondef(fn);
  IF position('target_erased' IN def) > 0 THEN RETURN; END IF; -- already applied
  occurrences := (length(def) - length(replace(def, token, ''))) / length(token);
  IF occurrences <> 1 THEN
    RAISE EXCEPTION 'S2-DEL-01 drift: expected the token once in purge_account_database_v2, found %', occurrences;
  END IF;
  EXECUTE replace(def, token, addition || token);
END
$patch$;

COMMIT;
