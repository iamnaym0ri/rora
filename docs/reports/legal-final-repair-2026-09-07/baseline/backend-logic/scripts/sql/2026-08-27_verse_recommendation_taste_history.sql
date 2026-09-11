-- Account-level Verse Hub recommendation taste projection and sparse history.
-- This is deliberately separate from Verse-internal feed/signal profiles.

create table if not exists public.verse_user_taste_profiles (
  user_id integer primary key references public.rora(id) on delete cascade,
  profile_revision bigint not null default 1 check (profile_revision > 0),
  model_version text not null check (length(btrim(model_version)) between 1 and 80),
  feature_schema_version integer not null default 1 check (feature_schema_version > 0),
  taste_vector jsonb not null default '{}'::jsonb
    check (jsonb_typeof(taste_vector) = 'object' and pg_column_size(taste_vector) <= 65536),
  source_summary jsonb not null default '{}'::jsonb
    check (jsonb_typeof(source_summary) = 'object' and pg_column_size(source_summary) <= 8192),
  created_recipe_keys text[] not null default '{}'::text[],
  joined_recipe_keys text[] not null default '{}'::text[],
  source_fingerprint text not null check (source_fingerprint ~ '^[0-9a-f]{64}$'),
  through_event_id bigint,
  through_event_at timestamptz,
  computed_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.verse_user_taste_checkpoints (
  id uuid primary key default gen_random_uuid(),
  user_id integer not null references public.rora(id) on delete cascade,
  profile_revision bigint not null check (profile_revision > 0),
  model_version text not null check (length(btrim(model_version)) between 1 and 80),
  feature_schema_version integer not null default 1 check (feature_schema_version > 0),
  taste_vector jsonb not null default '{}'::jsonb
    check (jsonb_typeof(taste_vector) = 'object' and pg_column_size(taste_vector) <= 65536),
  source_summary jsonb not null default '{}'::jsonb
    check (jsonb_typeof(source_summary) = 'object' and pg_column_size(source_summary) <= 8192),
  created_recipe_keys text[] not null default '{}'::text[],
  joined_recipe_keys text[] not null default '{}'::text[],
  source_fingerprint text not null check (source_fingerprint ~ '^[0-9a-f]{64}$'),
  through_event_id bigint,
  through_event_at timestamptz,
  reason text not null check (reason in (
    'initial', 'created', 'joined', 'left', 'liked', 'unliked',
    'dismissed', 'restored', 'periodic', 'rebuild', 'model_upgrade'
  )),
  captured_at timestamptz not null default now(),
  retain_until timestamptz not null,
  unique (user_id, profile_revision),
  unique (user_id, model_version, source_fingerprint)
);

create index if not exists verse_user_taste_checkpoints_timeline_idx
  on public.verse_user_taste_checkpoints (user_id, captured_at desc, id desc);

create index if not exists verse_user_taste_checkpoints_retention_idx
  on public.verse_user_taste_checkpoints (retain_until);

create index if not exists idx_vhe_user_created_id
  on public.verse_hub_events (user_id, created_at desc, id desc);

alter table public.verse_user_taste_profiles enable row level security;
alter table public.verse_user_taste_checkpoints enable row level security;

revoke all on table public.verse_user_taste_profiles from public, anon, authenticated;
revoke all on table public.verse_user_taste_checkpoints from public, anon, authenticated;
grant select, insert, update, delete on table public.verse_user_taste_profiles to service_role;
grant select, insert, update, delete on table public.verse_user_taste_checkpoints to service_role;

create or replace function public.persist_verse_user_taste_profile_v1(
  p_user_id integer,
  p_model_version text,
  p_feature_schema_version integer,
  p_taste_vector jsonb,
  p_source_summary jsonb,
  p_created_recipe_keys text[],
  p_joined_recipe_keys text[],
  p_source_fingerprint text,
  p_through_event_id bigint,
  p_through_event_at timestamptz,
  p_reason text,
  p_capture_checkpoint boolean,
  p_computed_at timestamptz,
  p_retain_days integer default 730
)
returns table(profile_revision bigint, checkpoint_created boolean)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_existing public.verse_user_taste_profiles%rowtype;
  v_revision bigint;
  v_reason text;
  v_checkpoint_created boolean := false;
  v_rows integer := 0;
begin
  if p_user_id is null or p_user_id <= 0 then
    raise exception 'valid user id required' using errcode = '22023';
  end if;
  if p_model_version is null or length(btrim(p_model_version)) not between 1 and 80 then
    raise exception 'valid model version required' using errcode = '22023';
  end if;
  if p_feature_schema_version is null or p_feature_schema_version <= 0 then
    raise exception 'valid feature schema version required' using errcode = '22023';
  end if;
  if p_source_fingerprint !~ '^[0-9a-f]{64}$' then
    raise exception 'valid source fingerprint required' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_taste_vector, '{}'::jsonb)) <> 'object'
     or pg_column_size(coalesce(p_taste_vector, '{}'::jsonb)) > 65536 then
    raise exception 'taste vector must be a bounded object' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(165172981, p_user_id);
  select * into v_existing
    from public.verse_user_taste_profiles
    where user_id = p_user_id
    for update;

  if found then
    if v_existing.source_fingerprint = p_source_fingerprint
       and v_existing.model_version = p_model_version
       and v_existing.feature_schema_version = p_feature_schema_version then
      update public.verse_user_taste_profiles
      set taste_vector = coalesce(p_taste_vector, '{}'::jsonb),
          source_summary = coalesce(p_source_summary, '{}'::jsonb),
          created_recipe_keys = coalesce(p_created_recipe_keys, '{}'::text[]),
          joined_recipe_keys = coalesce(p_joined_recipe_keys, '{}'::text[]),
          through_event_id = p_through_event_id,
          through_event_at = p_through_event_at,
          computed_at = coalesce(p_computed_at, now()),
          updated_at = now()
      where user_id = p_user_id;
      return query select v_existing.profile_revision, false;
      return;
    end if;
    v_revision := v_existing.profile_revision + 1;
    v_reason := case
      when v_existing.model_version <> p_model_version
        or v_existing.feature_schema_version <> p_feature_schema_version then 'model_upgrade'
      else p_reason
    end;
  else
    v_revision := 1;
    v_reason := 'initial';
  end if;

  if v_reason not in (
    'initial', 'created', 'joined', 'left', 'liked', 'unliked',
    'dismissed', 'restored', 'periodic', 'rebuild', 'model_upgrade'
  ) then
    v_reason := 'rebuild';
  end if;

  insert into public.verse_user_taste_profiles (
    user_id, profile_revision, model_version, feature_schema_version,
    taste_vector, source_summary, created_recipe_keys, joined_recipe_keys,
    source_fingerprint, through_event_id, through_event_at, computed_at,
    created_at, updated_at
  ) values (
    p_user_id, v_revision, p_model_version, p_feature_schema_version,
    coalesce(p_taste_vector, '{}'::jsonb), coalesce(p_source_summary, '{}'::jsonb),
    coalesce(p_created_recipe_keys, '{}'::text[]), coalesce(p_joined_recipe_keys, '{}'::text[]),
    p_source_fingerprint, p_through_event_id, p_through_event_at,
    coalesce(p_computed_at, now()), now(), now()
  )
  on conflict (user_id) do update set
    profile_revision = excluded.profile_revision,
    model_version = excluded.model_version,
    feature_schema_version = excluded.feature_schema_version,
    taste_vector = excluded.taste_vector,
    source_summary = excluded.source_summary,
    created_recipe_keys = excluded.created_recipe_keys,
    joined_recipe_keys = excluded.joined_recipe_keys,
    source_fingerprint = excluded.source_fingerprint,
    through_event_id = excluded.through_event_id,
    through_event_at = excluded.through_event_at,
    computed_at = excluded.computed_at,
    updated_at = now();

  if v_existing.user_id is null or p_capture_checkpoint is true or v_reason = 'model_upgrade' then
    insert into public.verse_user_taste_checkpoints (
      user_id, profile_revision, model_version, feature_schema_version,
      taste_vector, source_summary, created_recipe_keys, joined_recipe_keys,
      source_fingerprint, through_event_id, through_event_at, reason,
      captured_at, retain_until
    ) values (
      p_user_id, v_revision, p_model_version, p_feature_schema_version,
      coalesce(p_taste_vector, '{}'::jsonb), coalesce(p_source_summary, '{}'::jsonb),
      coalesce(p_created_recipe_keys, '{}'::text[]), coalesce(p_joined_recipe_keys, '{}'::text[]),
      p_source_fingerprint, p_through_event_id, p_through_event_at, v_reason,
      now(), now() + make_interval(days => greatest(1, least(coalesce(p_retain_days, 730), 3650)))
    )
    on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_checkpoint_created := v_rows > 0;
  end if;

  return query select v_revision, v_checkpoint_created;
end;
$$;

revoke all on function public.persist_verse_user_taste_profile_v1(
  integer, text, integer, jsonb, jsonb, text[], text[], text,
  bigint, timestamptz, text, boolean, timestamptz, integer
) from public, anon, authenticated;

grant execute on function public.persist_verse_user_taste_profile_v1(
  integer, text, integer, jsonb, jsonb, text[], text[], text,
  bigint, timestamptz, text, boolean, timestamptz, integer
) to service_role;
