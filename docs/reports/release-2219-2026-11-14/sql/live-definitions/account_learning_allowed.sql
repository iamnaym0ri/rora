CREATE OR REPLACE FUNCTION public.account_learning_allowed(p_user_id bigint, p_verse_type text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT NOT account_is_hidden(p_user_id)
 AND NOT EXISTS(SELECT 1 FROM rora_main_settings WHERE user_id=p_user_id AND
   (settings #>> '{verseSystem,data,allowPersonalization}'='false' OR settings #>> '{verseSystem,data,allowTasteLearning}'='false'))
 AND NOT EXISTS(SELECT 1 FROM verse_user_settings WHERE user_id=p_user_id AND (p_verse_type IS NULL OR verse_type=p_verse_type)
   AND settings #>> '{taste,tracking}'='false')
 AND NOT EXISTS(SELECT 1 FROM verse_sub_accounts WHERE user_id=p_user_id AND acc_settings #>> '{verse_settings,taste,tracking}'='false')
 AND EXISTS(SELECT 1 FROM rora WHERE id=p_user_id);
$function$

