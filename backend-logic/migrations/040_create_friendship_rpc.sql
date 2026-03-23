-- Atomic bidirectional friendship creation.
-- Inserts both directions in a single transaction so we never end up
-- with a one-sided friendship row.

create or replace function create_friendship(p_user_a bigint, p_user_b bigint)
returns void
language plpgsql
as $$
begin
  insert into friends (user_id, friend_id)
  values (p_user_a, p_user_b)
  on conflict (user_id, friend_id) do nothing;

  insert into friends (user_id, friend_id)
  values (p_user_b, p_user_a)
  on conflict (user_id, friend_id) do nothing;
end;
$$;
