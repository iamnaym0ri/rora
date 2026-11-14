CREATE OR REPLACE FUNCTION public.protective_settings_v1(doc jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
 SELECT coalesce(doc,'{}')||jsonb_build_object('privacy',coalesce(doc->'privacy','{}')||jsonb_build_object(
 'profileVisibility',CASE WHEN doc #>> '{privacy,profileVisibility}'='private' THEN 'private' ELSE 'friends' END,
 'linkedAccountsVisibility','self','directMessagePolicy',CASE WHEN doc #>> '{privacy,directMessagePolicy}'='none' THEN 'none' ELSE 'friends' END,
 'friendRequestPolicy',CASE WHEN doc #>> '{privacy,friendRequestPolicy}'='none' THEN 'none' ELSE 'friends_of_friends' END),
 'verseSystem',coalesce(doc->'verseSystem','{}')||jsonb_build_object('data',coalesce(doc #> '{verseSystem,data}','{}')||
 '{"allowPersonalization":false,"allowTasteLearning":false,"allowCooccurrenceLearning":false}'::jsonb))
$function$

