create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.verse_seed_assets (
  id uuid primary key default gen_random_uuid(),
  verse_type text not null default 'aesthetics',
  source_platform text not null,
  source_asset_id text not null,
  source_url text null,
  source_page_url text null,
  creator_name text null,
  creator_url text null,
  license_type text null,
  license_url text null,
  attribution_text text null,
  can_store_binary boolean not null default false,
  hotlink_only boolean not null default false,
  storage_object_key text null,
  image_url text not null,
  thumb_url text null,
  width integer null,
  height integer null,
  caption_raw text null,
  tags_raw text[] not null default '{}'::text[],
  source_payload jsonb not null default '{}'::jsonb,
  status text not null default 'discovered',
  dedupe_hash text null,
  feed_eligible boolean not null default false,
  curated_label text not null default 'Curated by Rora',
  moderation_status text not null default 'approved',
  processed_at timestamptz null,
  published_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint verse_seed_assets_source_unique unique (source_platform, source_asset_id),
  constraint verse_seed_assets_status_check check (status in ('discovered', 'queued', 'processing', 'processed', 'error')),
  constraint verse_seed_assets_moderation_check check (moderation_status in ('approved', 'review', 'blocked'))
);

create index if not exists verse_seed_assets_verse_status_idx
  on public.verse_seed_assets (verse_type, status, created_at desc);

create index if not exists verse_seed_assets_feed_idx
  on public.verse_seed_assets (verse_type, feed_eligible, published_at desc, created_at desc);

create index if not exists verse_seed_assets_dedupe_hash_idx
  on public.verse_seed_assets (dedupe_hash)
  where dedupe_hash is not null;

drop trigger if exists trg_verse_seed_assets_updated_at on public.verse_seed_assets;
create trigger trg_verse_seed_assets_updated_at
before update on public.verse_seed_assets
for each row
execute function public.set_updated_at();

create table if not exists public.verse_seed_asset_features (
  asset_id uuid primary key references public.verse_seed_assets(id) on delete cascade,
  verse_type text not null default 'aesthetics',
  aesthetic_vec jsonb not null default '{}'::jsonb,
  top_aesthetics text[] not null default '{}'::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  img_emb vector(512) null,
  txt_emb vector(512) null,
  emb_model text null,
  emb_version integer null,
  emb_updated_at timestamptz null,
  top_aesthetic text null,
  top_aesthetic_sim real null
);

create index if not exists verse_seed_asset_features_verse_idx
  on public.verse_seed_asset_features (verse_type);

create index if not exists verse_seed_asset_features_img_emb_hnsw
  on public.verse_seed_asset_features
  using hnsw (img_emb vector_cosine_ops);

create index if not exists verse_seed_asset_features_txt_emb_hnsw
  on public.verse_seed_asset_features
  using hnsw (txt_emb vector_cosine_ops);

create index if not exists verse_seed_asset_features_null_top_idx
  on public.verse_seed_asset_features (verse_type, emb_updated_at)
  where top_aesthetic is null;

drop trigger if exists trg_verse_seed_asset_features_updated_at on public.verse_seed_asset_features;
create trigger trg_verse_seed_asset_features_updated_at
before update on public.verse_seed_asset_features
for each row
execute function public.set_updated_at();

create table if not exists public.verse_seed_embedding_jobs (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references public.verse_seed_assets(id) on delete cascade,
  verse_type text not null default 'aesthetics',
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  priority integer not null default 100,
  attempt_count integer not null default 0,
  last_error text null,
  claimed_by text null,
  claimed_at timestamptz null,
  available_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint verse_seed_embedding_jobs_asset_unique unique (asset_id),
  constraint verse_seed_embedding_jobs_status_check check (status in ('pending', 'processing', 'done', 'error'))
);

create index if not exists verse_seed_embedding_jobs_claim_idx
  on public.verse_seed_embedding_jobs (status, available_at, priority desc, created_at asc);

create index if not exists verse_seed_embedding_jobs_verse_idx
  on public.verse_seed_embedding_jobs (verse_type, status, available_at);

drop trigger if exists trg_verse_seed_embedding_jobs_updated_at on public.verse_seed_embedding_jobs;
create trigger trg_verse_seed_embedding_jobs_updated_at
before update on public.verse_seed_embedding_jobs
for each row
execute function public.set_updated_at();

create table if not exists public.verse_seed_asset_events (
  id uuid primary key default gen_random_uuid(),
  verse_type text not null default 'aesthetics',
  asset_id uuid not null references public.verse_seed_assets(id) on delete cascade,
  subaccount_id bigint not null references public.verse_sub_accounts(id) on delete cascade,
  event_type text not null,
  event_value double precision null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint verse_seed_asset_events_type_check check (event_type in ('view', 'open', 'like', 'save', 'hide', 'dismiss'))
);

create index if not exists verse_seed_asset_events_asset_idx
  on public.verse_seed_asset_events (asset_id, created_at desc);

create index if not exists verse_seed_asset_events_subaccount_idx
  on public.verse_seed_asset_events (subaccount_id, verse_type, created_at desc);

create index if not exists verse_seed_asset_events_type_idx
  on public.verse_seed_asset_events (event_type, created_at desc);

create or replace view public.verse_builder_feature_sources as
select
  'post'::text as entity_type,
  f.post_id::text as entity_id,
  f.verse_type,
  f.post_id,
  null::uuid as asset_id,
  f.img_emb,
  f.txt_emb,
  f.aesthetic_vec,
  f.top_aesthetic,
  f.top_aesthetics,
  f.emb_model,
  f.emb_version,
  f.emb_updated_at,
  p.created_at as source_created_at,
  p.updated_at as source_updated_at,
  p.created_at as source_published_at,
  coalesce(
    (
      select elem->>'url'
      from jsonb_array_elements(coalesce(p.media, '[]'::jsonb)) elem
      where coalesce((elem->>'isCover')::boolean, false) = true
      limit 1
    ),
    (
      select coalesce(elem->>'url', elem->>'image', elem->>'src')
      from jsonb_array_elements(coalesce(p.media, '[]'::jsonb)) elem
      where coalesce(elem->>'kind', 'image') = 'image'
      limit 1
    )
  ) as thumb_url,
  coalesce(
    (
      select coalesce(elem->>'url', elem->>'image', elem->>'src')
      from jsonb_array_elements(coalesce(p.media, '[]'::jsonb)) elem
      where coalesce((elem->>'isCover')::boolean, false) = true
      limit 1
    ),
    (
      select coalesce(elem->>'url', elem->>'image', elem->>'src')
      from jsonb_array_elements(coalesce(p.media, '[]'::jsonb)) elem
      where coalesce(elem->>'kind', 'image') = 'image'
      limit 1
    )
  ) as image_url,
  nullif(p.text_content, '') as caption_raw,
  null::text as source_platform,
  null::text as source_asset_id,
  null::text as source_page_url,
  null::text as attribution_text,
  null::text as creator_name,
  null::text as creator_url,
  null::text as license_type,
  null::text as license_url,
  false as feed_eligible,
  null::text as curated_label,
  'approved'::text as moderation_status
from public.verse_feed_post_features f
join public.rora_posts p
  on p.id = f.post_id
union all
select
  'seed_asset'::text as entity_type,
  sf.asset_id::text as entity_id,
  sf.verse_type,
  null::bigint as post_id,
  sf.asset_id,
  sf.img_emb,
  sf.txt_emb,
  sf.aesthetic_vec,
  sf.top_aesthetic,
  sf.top_aesthetics,
  sf.emb_model,
  sf.emb_version,
  sf.emb_updated_at,
  a.created_at as source_created_at,
  a.updated_at as source_updated_at,
  coalesce(a.published_at, a.created_at) as source_published_at,
  coalesce(a.thumb_url, a.image_url) as thumb_url,
  a.image_url,
  a.caption_raw,
  a.source_platform,
  a.source_asset_id,
  a.source_page_url,
  a.attribution_text,
  a.creator_name,
  a.creator_url,
  a.license_type,
  a.license_url,
  a.feed_eligible,
  a.curated_label,
  a.moderation_status
from public.verse_seed_asset_features sf
join public.verse_seed_assets a
  on a.id = sf.asset_id
where a.status = 'processed'
  and a.moderation_status = 'approved';

alter table public.verse_seed_assets enable row level security;
drop policy if exists "approved_select" on public.verse_seed_assets;
create policy "approved_select" on public.verse_seed_assets
for select to authenticated
using (
  moderation_status = 'approved'
  and status = 'processed'
);

alter table public.verse_seed_asset_features enable row level security;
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
  )
);

alter table public.verse_seed_asset_events enable row level security;
drop policy if exists "own_select" on public.verse_seed_asset_events;
create policy "own_select" on public.verse_seed_asset_events
for select to authenticated
using (
  exists (
    select 1
    from public.verse_sub_accounts sa
    where sa.id = verse_seed_asset_events.subaccount_id
      and sa.user_id = get_app_user_id()
  )
);

drop policy if exists "owner_insert" on public.verse_seed_asset_events;
create policy "owner_insert" on public.verse_seed_asset_events
for insert to authenticated
with check (
  exists (
    select 1
    from public.verse_sub_accounts sa
    where sa.id = verse_seed_asset_events.subaccount_id
      and sa.user_id = get_app_user_id()
  )
);
