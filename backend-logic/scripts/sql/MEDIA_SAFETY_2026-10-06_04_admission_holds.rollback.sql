-- Rollback for MEDIA_SAFETY_2026-10-06_04_admission_holds.sql.
--
-- REMOVES THE DATABASE ENFORCEMENT of admission: run it only with the API in
-- RORA_MEDIA_ADMISSION_MODE=refuse_new (or hold_all), never as a step towards
-- publish-first. Run after the rollbacks of 14..05.
--
-- Drops the hold, record, Channel Hub, job, ledger-guard, release-guard and
-- inbox triggers and their functions, revokes service_role's INSERT on the ledger; restores production's
-- enqueue_main_message_notification_v1, claim_main_message_notifications_v1 and
-- get_channel_hub_attachment_access_target exactly; drops the two
-- media_admission columns and moderation_media_jobs.admission_id.
-- Held messages stay held: their moderation_subject_state rows are not touched
-- and nothing is released. Jobs already queued keep their rows (media_url
-- 'admission:<id>'); the production worker skips them as obsolete.
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_04_admission_holds.rollback.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DROP TRIGGER IF EXISTS a_media_admission ON public.main_messages;
DROP TRIGGER IF EXISTS a_media_admission ON public.dm_messages;
DROP TRIGGER IF EXISTS a_media_admission ON public.verse_chat_messages;
DROP TRIGGER IF EXISTS a_media_admission_record ON public.main_messages;
DROP TRIGGER IF EXISTS a_media_admission_record ON public.dm_messages;
DROP TRIGGER IF EXISTS a_media_admission_record ON public.verse_chat_messages;
DROP TRIGGER IF EXISTS a_media_admission_attachment ON public.channel_hub_message_attachments;
DO $$ BEGIN
  IF to_regclass('public.media_admissions') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS media_safety_admission_job ON public.media_admissions;
    DROP TRIGGER IF EXISTS media_safety_write_guard ON public.media_admissions;
    DROP TRIGGER IF EXISTS media_safety_admission_supersede ON public.media_admissions;
    REVOKE INSERT ON TABLE public.media_admissions FROM service_role;
  END IF;
END $$;
DROP TRIGGER IF EXISTS media_safety_release_guard ON public.moderation_subject_state;
DROP TRIGGER IF EXISTS media_safety_held_target ON public.inbox_events;

CREATE OR REPLACE FUNCTION "public"."enqueue_main_message_notification_v1"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$ begin
  -- Deliberately no historical backfill. The trigger is the rollout cutoff.
  insert into public.main_message_notification_jobs(message_id,user_id) values(new.id,new.sender_id);
  return new;
end $$;

CREATE OR REPLACE FUNCTION "public"."claim_main_message_notifications_v1"("p_owner" "uuid", "p_limit" integer DEFAULT 25, "p_message_id" bigint DEFAULT NULL::bigint) RETURNS SETOF "public"."main_message_notification_jobs"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$ begin
  delete from public.main_message_notification_jobs where expires_at < now()-interval '20 hours';
  update public.main_message_notification_jobs set state='failed',lease_owner=null,lease_until=null,
    last_error_code='budget_expired' where state in ('pending','processing')
    and (expires_at<=now() or (attempts>=6 and coalesce(lease_until,now())<=now()));
  return query with due as (
    select message_id from public.main_message_notification_jobs
    where (p_message_id is null or message_id=p_message_id) and attempts<6 and expires_at>now()
      and ((state='pending' and next_attempt_at<=now()) or (state='processing' and lease_until<=now()))
    order by next_attempt_at,message_id for update skip locked limit least(greatest(p_limit,1),100)
  ) update public.main_message_notification_jobs j set state='processing', attempts=j.attempts+1,
    lease_owner=p_owner,lease_until=now()+interval '60 seconds'
    from due where j.message_id=due.message_id returning j.*;
end $$;

CREATE OR REPLACE FUNCTION "public"."get_channel_hub_attachment_access_target"("p_message_id" "uuid", "p_attachment_id" "uuid") RETURNS TABLE("message_id" "uuid", "attachment_id" "uuid", "verse_id" bigint, "room_id" bigint, "channel_id" bigint, "actor_user_id" bigint, "sender_subaccount_id" bigint, "content" "text", "message_created_at" timestamp with time zone, "storage_bucket" "text", "storage_object_key" "text", "content_enc" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
    AS $$
  SELECT m.id,a.id,r.verse_id,m.room_id,m.channel_id,r.actor_user_id,m.sender_subaccount_id,
         m.content,m.created_at,s.storage_bucket,s.storage_object_key,m.content_enc
    FROM public.channel_hub_message_attachments a
    JOIN public.channel_hub_attachment_stages s ON s.id=a.stage_id
    JOIN public.verse_chat_messages m ON m.id=a.message_id
    JOIN public.channel_hub_send_receipts r ON r.message_id=m.id
   WHERE m.id=p_message_id AND a.id=p_attachment_id AND s.status='committed'
     AND s.committed_message_id=m.id AND r.attachment_stage_id=s.id
$$;

DROP FUNCTION IF EXISTS public.media_safety_held_target_v1();
DROP FUNCTION IF EXISTS public.media_safety_release_guard_v1();
DROP FUNCTION IF EXISTS public.media_safety_admission_write_guard_v1();
DROP FUNCTION IF EXISTS public.media_safety_admission_supersede_v1();
DROP FUNCTION IF EXISTS public.media_safety_slot_target_check_v1(text, text, jsonb, bigint);
DROP FUNCTION IF EXISTS public.media_safety_admission_job_v1();
DROP FUNCTION IF EXISTS public.media_safety_hub_attachment_hold_v1();
DROP FUNCTION IF EXISTS public.media_safety_admission_record_v1();
DROP FUNCTION IF EXISTS public.media_safety_admission_hold_v1();
DROP FUNCTION IF EXISTS public.media_safety_hold_subject_v1(uuid, text, text, bigint);
DROP FUNCTION IF EXISTS public.media_safety_store_admission_v1(jsonb);
DROP FUNCTION IF EXISTS public.media_safety_build_admission_v1(text, text, bigint, jsonb, integer, jsonb, text);
DROP FUNCTION IF EXISTS public.media_safety_resolve_items_v1(jsonb);
DROP FUNCTION IF EXISTS public.media_safety_message_items_v1(text, jsonb);

DROP INDEX IF EXISTS public.moderation_media_jobs_admission_idx;
ALTER TABLE public.moderation_media_jobs DROP COLUMN IF EXISTS admission_id;
ALTER TABLE public.verse_chat_messages DROP COLUMN IF EXISTS media_admission;
ALTER TABLE public.dm_messages DROP COLUMN IF EXISTS media_admission;

COMMIT;
