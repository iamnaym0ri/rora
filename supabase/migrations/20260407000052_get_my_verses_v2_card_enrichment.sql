-- Verse System V2 — Phase C5
-- Extends get_my_verses(p_user_id) with the minimum additional fields the
-- owned-verse hero card actually needs so the My Verses remodel does not
-- have to round-trip for identity, accent, or activity metadata.
--
-- Added SELECT fields (owned list only — joined list is unchanged):
--   * tagline         — builder_config->>'tagline'
--   * description     — builder_config->>'description'
--   * accent_color    — compiled_payload->routes->feed->features[0]->ui->accentColor
--                       (falls back to builder_config->>'accent_color')
--   * hero_type       — builder_config->hero->>'type'
--   * hero_value      — builder_config->hero->>'value'
--   * last_activity_at — greatest of:
--                         max(verse_chat_messages.created_at) across all
--                           active rooms in the verse
--                         max(rora_posts.created_at) across all posts whose
--                           verse_subaccount_id belongs to a membership of
--                           this verse (same subaccount path already used
--                           for total_likes in B5)
--                        — cheap: no new indexes, small per-owned-verse set.
--
-- Unchanged: member_count, room_count, total_likes, created_at ordering.
-- The non-trivial `created_at` derivation is preserved verbatim.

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
      ) as total_likes,
      -- C5 — card enrichment
      vers.builder_config->>'tagline'     as tagline,
      vers.builder_config->>'description' as description,
      coalesce(
        vers.compiled_payload#>>'{routes,feed,features,0,props,ui,accentColor}',
        vers.builder_config->>'accent_color'
      ) as accent_color,
      vers.builder_config#>>'{hero,type}'  as hero_type,
      vers.builder_config#>>'{hero,value}' as hero_value,
      (
        select greatest(
          (
            select max(m.created_at)
            from public.verse_chat_messages m
            join public.verse_chat_rooms r on r.id = m.room_id
            where r.verse_id = vers.verse_id
              and r.status = 'active'
          ),
          (
            select max(p.created_at)
            from public.rora_posts p
            where p.verse_subaccount_id in (
              select vm3.subaccount_id
              from public.verse_memberships vm3
              where vm3.verse_id = vers.verse_id
                and vm3.subaccount_id is not null
            )
          )
        )
      ) as last_activity_at
    from public.verses vers
    left join public.verse_memberships vm
      on vm.verse_id = vers.verse_id
     and vm.status = 'active'
    where vers.owner_user_id = p_user_id
      and vers.status = 'active'
    group by vers.verse_id, vers.slug, vers.template_key, vers.visibility, vers.status,
             vers.compiled_payload, vers.builder_config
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
