-- SELF-VERSE REBUILD — Phase 10B Task 2
-- Extends get_my_verses(p_user_id) so each owned/joined row carries the
-- compiled `default_surface` (manifest.runtime.defaultSurface) from
-- compiled_payload. The frontend's resolveVerseEntryPath helper reads it
-- to route the user to the verse's declared landing surface (feed, board,
-- messages, etc.) instead of a hardcoded /feed.
--
-- Predefined verses without a manifest produce NULL — the helper falls
-- back to /feed in that case, so this migration is strictly additive.
--
-- Unchanged: every existing field. Only adds `default_surface` per row.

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
      -- PHASE-10B: surface the compiled defaultSurface so the frontend can
      -- route entry navigation honestly. NULL when no manifest is present.
      vers.compiled_payload#>>'{manifest,runtime,defaultSurface}' as default_surface,
      count(vm.id) as member_count,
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
      -- PHASE-10B: surface defaultSurface for joined verses too so the
      -- inbox-accept flow and any future "open joined verse" entry point
      -- routes to the verse's declared landing surface.
      vers.compiled_payload#>>'{manifest,runtime,defaultSurface}' as default_surface,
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
