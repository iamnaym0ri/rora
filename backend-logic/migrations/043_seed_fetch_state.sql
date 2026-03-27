create table if not exists public.verse_seed_fetch_state (
  id uuid primary key default gen_random_uuid(),
  source_platform text not null,
  verse_type text not null default 'aesthetics',
  family_key text not null,
  query_variant text not null,
  last_page integer not null default 1,
  last_run_at timestamptz null,
  duplicate_streak integer not null default 0,
  cooldown_until timestamptz null,
  times_used integer not null default 0,
  last_result_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint verse_seed_fetch_state_unique unique (source_platform, verse_type, family_key, query_variant),
  constraint verse_seed_fetch_state_last_page_check check (last_page >= 1),
  constraint verse_seed_fetch_state_duplicate_streak_check check (duplicate_streak >= 0),
  constraint verse_seed_fetch_state_times_used_check check (times_used >= 0),
  constraint verse_seed_fetch_state_last_result_count_check check (last_result_count >= 0)
);

create index if not exists verse_seed_fetch_state_rotation_idx
  on public.verse_seed_fetch_state (source_platform, verse_type, cooldown_until, last_run_at, times_used, family_key);

create index if not exists verse_seed_fetch_state_family_idx
  on public.verse_seed_fetch_state (verse_type, family_key, updated_at desc);

drop trigger if exists trg_verse_seed_fetch_state_updated_at on public.verse_seed_fetch_state;
create trigger trg_verse_seed_fetch_state_updated_at
before update on public.verse_seed_fetch_state
for each row
execute function public.set_updated_at();

alter table public.verse_seed_fetch_state enable row level security;
