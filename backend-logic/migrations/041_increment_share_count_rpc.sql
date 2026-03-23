-- Atomic share_count increment for rora_posts.
-- Avoids read-then-write race conditions.

create or replace function increment_share_count(p_post_id bigint)
returns void
language sql
as $$
  update rora_posts
  set share_count = coalesce(share_count, 0) + 1
  where id = p_post_id;
$$;
