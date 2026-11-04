-- W22: additive persisted image-save preference. No row rewrite/backfill.
-- Sensitive owner-authority function; pre-approved, owner-grant production only.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.verses IN ACCESS EXCLUSIVE MODE;
DO $guard$
DECLARE c text;
BEGIN
 FOREACH c IN ARRAY ARRAY['allow_image_save','content_policy_revision'] LOOP
  IF EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.verses'::regclass AND attname=c AND NOT attisdropped)
   AND (SELECT col_description(attrelid,attnum) FROM pg_attribute WHERE attrelid='public.verses'::regclass AND attname=c AND NOT attisdropped)
    IS DISTINCT FROM 'PLATFORM-SWEEP migration37: owner content policy' THEN
   RAISE EXCEPTION 'unexpected_content_policy_column';
  END IF;
 END LOOP;
 IF to_regprocedure('public.set_verse_content_policy_v1(integer,bigint,boolean,bigint)') IS NOT NULL
 AND obj_description(to_regprocedure('public.set_verse_content_policy_v1(integer,bigint,boolean,bigint)'),'pg_proc')
  IS DISTINCT FROM 'PLATFORM-SWEEP migration37: owner content policy' THEN RAISE EXCEPTION 'unexpected_content_policy_function'; END IF;
END $guard$;
ALTER TABLE public.verses ADD COLUMN IF NOT EXISTS allow_image_save boolean NOT NULL DEFAULT true;
ALTER TABLE public.verses ADD COLUMN IF NOT EXISTS content_policy_revision bigint NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.verses.allow_image_save IS 'PLATFORM-SWEEP migration37: owner content policy';
COMMENT ON COLUMN public.verses.content_policy_revision IS 'PLATFORM-SWEEP migration37: owner content policy';
DO $constraint$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.verses'::regclass AND conname='verse_content_policy_revision_safe') THEN
  ALTER TABLE public.verses ADD CONSTRAINT verse_content_policy_revision_safe CHECK(content_policy_revision BETWEEN 0 AND 9007199254740991);
 END IF;
END $constraint$;
CREATE OR REPLACE FUNCTION public.set_verse_content_policy_v1(p_verse_id integer,p_actor bigint,p_allow boolean,p_revision bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET statement_timeout='3s'
AS $fn$
DECLARE v public.verses%ROWTYPE;
BEGIN
 IF p_verse_id IS NULL OR p_verse_id<=0 OR p_actor IS NULL OR p_actor<=0 OR p_actor>9007199254740991
 OR p_allow IS NULL OR p_revision IS NULL OR p_revision<0 OR p_revision>9007199254740991 THEN
  RETURN jsonb_build_object('code','invalid_content_policy'); END IF;
 SELECT * INTO v FROM public.verses WHERE verse_id=p_verse_id FOR UPDATE;
 IF NOT FOUND OR v.status IS DISTINCT FROM 'active'
 OR EXISTS(SELECT 1 FROM public.verse_platform_containment WHERE verse_id=p_verse_id AND state='quarantined') THEN
  RETURN jsonb_build_object('code','verse_not_found'); END IF;
 IF v.owner_user_id IS DISTINCT FROM p_actor THEN RETURN jsonb_build_object('code','NOT_VERSE_OWNER'); END IF;
 IF v.content_policy_revision<>p_revision OR p_revision=9007199254740991 THEN
  RETURN jsonb_build_object('code','content_policy_conflict'); END IF;
 UPDATE public.verses SET allow_image_save=p_allow,content_policy_revision=content_policy_revision+1
 WHERE verse_id=p_verse_id RETURNING * INTO v;
 RETURN jsonb_build_object('verse_id',v.verse_id,'owner_user_id',v.owner_user_id,
   'allow_image_save',v.allow_image_save,'content_policy_revision',v.content_policy_revision);
END $fn$;
COMMENT ON FUNCTION public.set_verse_content_policy_v1(integer,bigint,boolean,bigint) IS 'PLATFORM-SWEEP migration37: owner content policy';
REVOKE ALL ON FUNCTION public.set_verse_content_policy_v1(integer,bigint,boolean,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_verse_content_policy_v1(integer,bigint,boolean,bigint) TO service_role;
COMMIT;
