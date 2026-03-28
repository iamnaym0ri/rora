alter table public.verse_seed_assets
  add column if not exists promoted_post_id bigint null references public.rora_posts(id) on delete set null;

create unique index if not exists verse_seed_assets_promoted_post_id_uidx
  on public.verse_seed_assets (promoted_post_id)
  where promoted_post_id is not null;

create index if not exists verse_seed_assets_promotable_idx
  on public.verse_seed_assets (verse_type, promoted_post_id, published_at desc, created_at desc)
  where status = 'processed'
    and moderation_status = 'approved'
    and feed_eligible = true;

drop function if exists public.promote_seed_asset_to_post(uuid, bigint, bigint, text);

create or replace function public.promote_seed_asset_to_post(
  p_asset_id uuid,
  p_user_id bigint,
  p_verse_subaccount_id bigint,
  p_verse_id text default 'aesthetics',
  p_caption text default null,
  p_media jsonb default null,
  p_hashtags text[] default null,
  p_metadata jsonb default null
)
returns table (
  post_id bigint,
  created boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  asset_row public.verse_seed_assets%rowtype;
  created_post public.rora_posts%rowtype;
begin
  select *
    into asset_row
  from public.verse_seed_assets
  where id = p_asset_id
  for update;

  if not found then
    raise exception 'Seed asset % not found', p_asset_id;
  end if;

  if asset_row.promoted_post_id is not null then
    return query
    select asset_row.promoted_post_id, false;
    return;
  end if;

  if asset_row.status <> 'processed'
     or asset_row.moderation_status <> 'approved'
     or coalesce(asset_row.feed_eligible, false) <> true then
    raise exception 'Seed asset % is not eligible for promotion', p_asset_id;
  end if;

  select *
    into created_post
  from public.create_verse_post(
    p_user_id => p_user_id::integer,
    p_verse_subaccount_id => p_verse_subaccount_id::integer,
    p_verse_type => asset_row.verse_type,
    p_verse_id => coalesce(nullif(p_verse_id, ''), asset_row.verse_type, 'aesthetics'),
    p_caption => coalesce(p_caption, asset_row.caption_raw, ''),
    p_media => coalesce(p_media, '[]'::jsonb),
    p_hashtags => coalesce(p_hashtags, asset_row.tags_raw[1:10], '{}'::text[]),
    p_visibility => 'public'::text,
    p_metadata => coalesce(p_metadata, '{}'::jsonb)
  )
  limit 1;

  if created_post.id is null then
    raise exception 'Failed to create promoted post for seed asset %', p_asset_id;
  end if;

  update public.verse_seed_assets
  set promoted_post_id = created_post.id,
      published_at = coalesce(published_at, now()),
      updated_at = now()
  where id = p_asset_id;

  return query
  select created_post.id, true;
end;
$$;

grant execute on function public.promote_seed_asset_to_post(uuid, bigint, bigint, text, text, jsonb, text[], jsonb) to service_role;
