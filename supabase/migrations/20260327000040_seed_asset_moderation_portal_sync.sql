update public.verse_seed_assets
set verse_type = 'aesthetics'
where lower(coalesce(verse_type, '')) = 'aesthetic';

update public.verse_seed_asset_features
set verse_type = 'aesthetics'
where lower(coalesce(verse_type, '')) = 'aesthetic';

update public.verse_seed_embedding_jobs
set verse_type = 'aesthetics'
where lower(coalesce(verse_type, '')) = 'aesthetic';

update public.verse_seed_asset_events
set verse_type = 'aesthetics'
where lower(coalesce(verse_type, '')) = 'aesthetic';

do $$
begin
  if to_regclass('public.verse_seed_fetch_state') is not null then
    execute $sql$
      update public.verse_seed_fetch_state
      set verse_type = 'aesthetics'
      where lower(coalesce(verse_type, '')) = 'aesthetic'
    $sql$;
  end if;
end $$;

update public.verse_seed_assets
set
  feed_eligible = case
    when status = 'processed' and moderation_status = 'approved' then true
    else false
  end,
  published_at = case
    when status = 'processed' and moderation_status = 'approved' then coalesce(published_at, now())
    else published_at
  end,
  updated_at = now()
where
  feed_eligible is distinct from case
    when status = 'processed' and moderation_status = 'approved' then true
    else false
  end
  or (
    status = 'processed'
    and moderation_status = 'approved'
    and published_at is null
  );

do $$
begin
  if to_regclass('public.moderation_subject_state') is not null then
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
  end if;
end $$;

do $$
declare
  constraint_name text;
begin
  if to_regclass('public.moderation_subject_state') is not null then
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
      execute format('alter table public.moderation_subject_state drop constraint %I', constraint_name);
    end loop;

    begin
      execute $sql$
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
        )
      $sql$;
    exception
      when duplicate_object then null;
    end;
  end;
end $$;

drop policy if exists "approved_select" on public.verse_seed_assets;
create policy "approved_select" on public.verse_seed_assets
for select to authenticated
using (
  moderation_status = 'approved'
  and status = 'processed'
  and feed_eligible = true
);

drop policy if exists "approved_select" on public.verse_seed_asset_features;
create policy "approved_select" on public.verse_seed_asset_features
for select to authenticated
using (
  exists (
    select 1
    from public.verse_seed_assets a
    where a.id = verse_seed_asset_features.asset_id
      and a.moderation_status = 'approved'
      and a.status = 'processed'
      and a.feed_eligible = true
  )
);
