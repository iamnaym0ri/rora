CREATE OR REPLACE FUNCTION public.account_is_hidden(p_user_id bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT EXISTS(SELECT 1 FROM rora WHERE id=p_user_id AND eligibility_review_required)
 OR EXISTS(SELECT 1 FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status IN ('pending','purging'))
 OR EXISTS(SELECT 1 FROM account_erasure_ledger WHERE user_id=p_user_id)
 OR EXISTS(SELECT 1 FROM account_restore_restrictions WHERE user_id=p_user_id);
$function$

