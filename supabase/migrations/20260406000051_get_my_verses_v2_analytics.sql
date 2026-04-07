-- Verse System V2 — Phase B5
-- Extends get_my_verses(p_user_id) so the "My Verses" hub card has the
-- minimum analytics it needs without a second round trip:
--
--   * room_count   — number of active rooms in the verse
--                    (queries verse_chat_rooms — added in B1-C)
--   * total_likes  — sum of like_count across all rora_posts whose
--                    verse_subaccount_id belongs to a membership of this
--                    verse. rora_posts.verse_id is a text slug column for
--                    legacy reasons and cannot be joined to verses.verse_id
--                    directly, so the subaccount path is the canonical link.
--
-- Visit count is intentionally NOT added — it requires events
-- instrumentation that does not exist yet (see brief Phase B5).
--
-- The deployed body contains a non-trivial `created_at` derivation
-- (max(case when vm.user_id = p_user_id and vm.role = 'owner' ...) which
-- is preserved verbatim. Only the SELECT list and GROUP BY are touched.

CREATE OR REPLACE FUNCTION public.get_my_verses(p_user_id bigint)
 RETURNS json
 LANGUAGE plpgsql
AS $function$
declare
  owned_verses json;
  joined_verses json;
begin
  select json_agg(row_to_json(v)) into owned_verses
  from (
    select
      vers.verse_id,
      vers.slug,
      vers.template_key,
      vers.visibility,
      vers.status,
      max(case when vm.user_id = p_user_id and vm.role = 'owner' then vm.joined_at end) as created_at,
      vers.compiled_payload->>'name' as name,
      vers.compiled_payload->'routes' as routes,
      count(vm.id) as member_count,
      -- B5 — Hub analytics minimal additions
      (
        select count(*)::int
        from public.verse_chat_rooms r
        where r.verse_id = vers.verse_id
          and r.status   = 'active'
      ) as room_count,
      (
        select coalesce(sum(p.like_count), 0)::bigint
        from public.rora_posts p
        where p.verse_subaccount_id in (
          select vm2.subaccount_id
          from public.verse_memberships vm2
          where vm2.verse_id = vers.verse_id
            and vm2.subaccount_id is not null
        )
      ) as total_likes
    from public.verses vers
    left join public.verse_memberships vm
      on vm.verse_id = vers.verse_id
     and vm.status = 'active'
    where vers.owner_user_id = p_user_id
      and vers.status = 'active'
    group by vers.verse_id, vers.slug, vers.template_key, vers.visibility, vers.status, vers.compiled_payload
    order by max(case when vm.user_id = p_user_id and vm.role = 'owner' then vm.joined_at end) desc nulls last, vers.verse_id desc
  ) v;

  select json_agg(row_to_json(j)) into joined_verses
  from (
    select
      vers.verse_id,
      vers.slug,
      vers.template_key,
      vers.visibility,
      vers.status,
      vm.joined_at as created_at,
      vers.compiled_payload->>'name' as name,
      vm.role,
      vm.joined_at
    from public.verse_memberships vm
    join public.verses vers on vers.verse_id = vm.verse_id
    where vm.user_id = p_user_id
      and vm.status = 'active'
      and vm.role = 'member'
      and vers.status = 'active'
    order by vm.joined_at desc
  ) j;

  return json_build_object(
    'owned', coalesce(owned_verses, '[]'::json),
    'joined', coalesce(joined_verses, '[]'::json),
    'invited', '[]'::json
  );
end;
$function$;
