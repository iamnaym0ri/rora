create or replace function public.rora_delete_user_dependents()
returns trigger
language plpgsql
as $function$
declare
  v_sub_ids bigint[];
  v_board_ids uuid[];
  v_post_ids bigint[];
begin
  select coalesce(array_agg(id), '{}'::bigint[])
    into v_sub_ids
  from public.verse_sub_accounts
  where user_id = old.id;

  select coalesce(array_agg(id), '{}'::bigint[])
    into v_post_ids
  from public.rora_posts
  where user_id = old.id;

  select coalesce(array_agg(id), '{}'::uuid[])
    into v_board_ids
  from public.verse_boards
  where subaccount_id = any(v_sub_ids);

  if coalesce(array_length(v_sub_ids, 1), 0) > 0 then
    update public.dm_messages
      set reply_to_message_id = null
      where reply_to_message_id in (
        select id
        from public.dm_messages
        where sender_subaccount_id = any(v_sub_ids)
      );

    update public.dm_threads
      set last_sender_subaccount_id = null
      where last_sender_subaccount_id = any(v_sub_ids);
  end if;

  if coalesce(array_length(v_sub_ids, 1), 0) > 0 then
    delete from public.verse_feed_events
      where subaccount_id = any(v_sub_ids);

    delete from public.verse_feed_user_profiles
      where subaccount_id = any(v_sub_ids);

    delete from public.verse_chat_messages
      where sender_subaccount_id = any(v_sub_ids);

    delete from public.verse_chat_memberships
      where subaccount_id = any(v_sub_ids);

    delete from public.verse_chat_presence
      where subaccount_id = any(v_sub_ids);

    delete from public.verse_search_history
      where sub_acc_id = any(v_sub_ids);

    delete from public.verse_activity_events
      where recipient_sub_acc_id = any(v_sub_ids)
         or actor_sub_acc_id = any(v_sub_ids);

    delete from public.dm_messages
      where sender_subaccount_id = any(v_sub_ids);

    delete from public.dm_members
      where subaccount_id = any(v_sub_ids);

    delete from public.call_participants
      where subaccount_id = any(v_sub_ids);

    delete from public.saved_content
      where source_subaccount_id = any(v_sub_ids);

    delete from public.verse_memberships
      where subaccount_id = any(v_sub_ids);

    if coalesce(array_length(v_board_ids, 1), 0) > 0 then
      delete from public.verse_board_items
        where board_id = any(v_board_ids);
    end if;

    delete from public.verse_boards
      where subaccount_id = any(v_sub_ids);
  end if;

  if coalesce(array_length(v_post_ids, 1), 0) > 0 then
    delete from public.saved_content sc
    using unnest(v_post_ids) as doomed_post(post_id)
    where sc.content_id = doomed_post.post_id::text
      and sc.content_type in ('main_post', 'main_tweet');

    delete from public.verse_feed_post_features
      where post_id = any(v_post_ids);

    delete from public.verse_embedding_jobs
      where post_id = any(v_post_ids);
  end if;

  delete from public.rora_post_likes
    where user_id = old.id
       or verse_subaccount_id = any(v_sub_ids)
       or post_id = any(v_post_ids);

  delete from public.rora_post_shares
    where user_id = old.id
       or post_id = any(v_post_ids);

  delete from public.rora_post_views
    where user_id = old.id
       or post_id = any(v_post_ids);

  delete from public.rora_comments
    where user_id = old.id
       or verse_subaccount_id = any(v_sub_ids)
       or post_id = any(v_post_ids);

  delete from public.saved_content
    where user_id = old.id;

  delete from public.verse_likes
    where user_id = old.id;

  delete from public.rora_posts
    where user_id = old.id
       or verse_subaccount_id = any(v_sub_ids);

  delete from public.call_sessions
    where creator_user_id = old.id
       or creator_subaccount_id = any(v_sub_ids);

  delete from public.call_participants
    where user_id = old.id
       or subaccount_id = any(v_sub_ids);

  delete from public.verse_chat_room_members
    where user_id = old.id;

  delete from public.verse_memberships
    where user_id = old.id;

  delete from public.main_messages
    where sender_id = old.id;

  delete from public.main_message_participants
    where user_id = old.id;

  delete from public.friends
    where user_id = old.id
       or friend_id = old.id;

  delete from public.friend_content_seen
    where user_id = old.id
       or friend_id = old.id;

  delete from public.user_blocks
    where user_id = old.id
       or blocked_user_id = old.id;

  delete from public.notifications
    where user_id = old.id
       or sender_id = old.id;

  delete from public.inbox_events
    where user_id = old.id
       or actor_id = old.id;

  delete from public.user_presence
    where user_id = old.id;

  delete from public.user_connectors
    where user_id = old.id;

  delete from public.connector_activity
    where user_id = old.id;

  delete from public.verse_user_settings
    where user_id = old.id;

  delete from public.rora_main_settings
    where user_id = old.id;

  delete from public.user_verse_activity_events
    where user_id = old.id;

  delete from public.verse_hub_events
    where user_id = old.id;

  delete from public.verse_user_tag_weights
    where user_id = old.id;

  delete from public.verse_user_verse_stats
    where user_id = old.id;

  delete from public.verse_sub_accounts
    where id = any(v_sub_ids);

  delete from public.user_profiles
    where user_id = old.id;

  return old;
end;
$function$;

drop trigger if exists trg_rora_delete_user_dependents on public.rora;

create trigger trg_rora_delete_user_dependents
before delete on public.rora
for each row
execute function public.rora_delete_user_dependents();

create or replace function public.erase_user_cascade(p_user_id bigint)
returns jsonb
language plpgsql
as $function$
declare
  v_sub_ids bigint[];
  v_board_ids uuid[];
  v_post_ids bigint[];
  v_username text;
  v_deleted_id bigint;
begin
  select username
    into v_username
  from public.rora
  where id = p_user_id;

  if v_username is null then
    raise exception 'User % not found', p_user_id;
  end if;

  select coalesce(array_agg(id), '{}'::bigint[])
    into v_sub_ids
  from public.verse_sub_accounts
  where user_id = p_user_id;

  select coalesce(array_agg(id), '{}'::bigint[])
    into v_post_ids
  from public.rora_posts
  where user_id = p_user_id;

  select coalesce(array_agg(id), '{}'::uuid[])
    into v_board_ids
  from public.verse_boards
  where subaccount_id = any(v_sub_ids);

  delete from public.rora
  where id = p_user_id
  returning id into v_deleted_id;

  if v_deleted_id is null then
    raise exception 'User % not found', p_user_id;
  end if;

  return jsonb_build_object(
    'erased', true,
    'user_id', p_user_id,
    'username', v_username,
    'sub_accounts_erased', coalesce(array_length(v_sub_ids, 1), 0),
    'posts_erased', coalesce(array_length(v_post_ids, 1), 0),
    'boards_erased', coalesce(array_length(v_board_ids, 1), 0)
  );
end;
$function$;
