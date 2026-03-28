do $$
declare
  constraint_name text;
begin
  if to_regclass('public.moderation_subject_state') is null then
    return;
  end if;

  for constraint_name in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'moderation_subject_state'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%subject_type%'
  loop
    execute format(
      'alter table public.moderation_subject_state drop constraint %I',
      constraint_name
    );
  end loop;

  alter table public.moderation_subject_state
    add constraint moderation_subject_state_subject_type_check
    check (
      subject_type in (
        'post',
        'comment',
        'seed_asset',
        'main_dm_message',
        'verse_dm_message',
        'verse_chat_message',
        'user_profile',
        'verse_profile'
      )
    );
end $$;

do $$
begin
  if to_regclass('public.moderation_subject_state') is null
     or to_regclass('public.verse_seed_assets') is null then
    return;
  end if;

  insert into public.moderation_subject_state (
    subject_type,
    subject_id,
    origin_architecture,
    verse_type,
    owner_user_id,
    owner_subaccount_id,
    visibility_state,
    decision_state,
    reason_codes,
    confidence_scores,
    policy_version,
    actioned_by,
    updated_at
  )
  select
    'seed_asset',
    a.id::text,
    'verse',
    a.verse_type,
    null,
    null,
    case
      when a.moderation_status = 'approved' then 'visible'
      when a.moderation_status = 'review' then 'quarantined'
      else 'removed'
    end,
    case
      when a.moderation_status = 'approved' then 'clean'
      else 'pending_review'
    end,
    '[]'::jsonb,
    '{}'::jsonb,
    null,
    null,
    now()
  from public.verse_seed_assets a
  on conflict (subject_type, subject_id)
  do update set
    origin_architecture = excluded.origin_architecture,
    verse_type = excluded.verse_type,
    owner_user_id = excluded.owner_user_id,
    owner_subaccount_id = excluded.owner_subaccount_id,
    visibility_state = excluded.visibility_state,
    decision_state = excluded.decision_state,
    reason_codes = excluded.reason_codes,
    confidence_scores = excluded.confidence_scores,
    policy_version = excluded.policy_version,
    actioned_by = excluded.actioned_by,
    updated_at = now();
end $$;
