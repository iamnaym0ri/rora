export const blockOperationsSql=`
CREATE FUNCTION public.blocked_call_participants_v1() RETURNS TABLE(room text,identity text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT DISTINCT c.provider_room_id,CASE WHEN p.subaccount_id IS NULL THEN 'user:'||p.user_id ELSE 'sub:'||p.subaccount_id END
 FROM public.call_sessions c JOIN public.call_participants p ON p.session_id=c.id
 LEFT JOIN public.verse_sub_accounts a ON a.id=p.subaccount_id
 JOIN public.user_blocks b ON b.kind='block' AND b.user_id=coalesce(p.user_id,a.user_id)
 WHERE c.status IN ('active','waiting') AND c.provider_room_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM public.call_participants q LEFT JOIN public.verse_sub_accounts s ON s.id=q.subaccount_id
 WHERE q.session_id=c.id AND coalesce(q.user_id,s.user_id)=b.blocked_user_id AND q.left_at IS NULL)
 LIMIT 100
$$;
REVOKE ALL ON FUNCTION public.blocked_call_participants_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.blocked_call_participants_v1() TO service_role;
`;
