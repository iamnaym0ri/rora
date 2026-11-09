CREATE OR REPLACE FUNCTION public.toggle_like(p_post_id bigint, p_user_id bigint)
 RETURNS TABLE(liked boolean, like_count integer)
 LANGUAGE plpgsql
AS $function$
declare
  v_liked boolean;
  v_new_like_count integer;
begin
  -- Check if like exists
  if exists (
    select 1
    from rora_post_likes l
    where l.post_id = p_post_id
      and l.user_id = p_user_id
  ) then

    -- UNLIKE
    delete from rora_post_likes l
    where l.post_id = p_post_id
      and l.user_id = p_user_id;

    update rora_posts p
    set like_count = greatest(p.like_count - 1, 0)
    where p.id = p_post_id;

    v_liked := false;

  else

    -- LIKE
    insert into rora_post_likes (post_id, user_id)
    values (p_post_id, p_user_id);

    update rora_posts p
    set like_count = p.like_count + 1
    where p.id = p_post_id;

    v_liked := true;

  end if;

  -- Fetch updated count
  select p.like_count
  into v_new_like_count
  from rora_posts p
  where p.id = p_post_id;

  return query
  select v_liked, v_new_like_count;
end;
$function$

