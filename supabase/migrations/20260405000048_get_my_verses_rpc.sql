CREATE OR REPLACE FUNCTION get_my_verses(p_user_id bigint)
RETURNS json
LANGUAGE plpgsql
AS $$
DECLARE
  owned_verses json;
  joined_verses json;
BEGIN
  SELECT json_agg(row_to_json(v)) INTO owned_verses
  FROM (
    SELECT
      vers.verse_id, vers.slug, vers.template_key,
      vers.visibility, vers.status, vers.created_at,
      vers.compiled_payload->>'name' as name,
      vers.compiled_payload->'routes' as routes,
      COUNT(vm.id) as member_count
    FROM verses vers
    LEFT JOIN verse_memberships vm
      ON vm.verse_id = vers.verse_id AND vm.status = 'active'
    WHERE vers.owner_user_id = p_user_id
      AND vers.status = 'active'
    GROUP BY vers.verse_id
    ORDER BY vers.created_at DESC
  ) v;

  SELECT json_agg(row_to_json(j)) INTO joined_verses
  FROM (
    SELECT
      vers.verse_id, vers.slug, vers.template_key,
      vers.visibility, vers.status, vers.created_at,
      vers.compiled_payload->>'name' as name,
      vm.role, vm.joined_at
    FROM verse_memberships vm
    JOIN verses vers ON vers.verse_id = vm.verse_id
    WHERE vm.user_id = p_user_id
      AND vm.status = 'active'
      AND vm.role = 'member'
      AND vers.status = 'active'
    ORDER BY vm.joined_at DESC
  ) j;

  RETURN json_build_object(
    'owned', COALESCE(owned_verses, '[]'::json),
    'joined', COALESCE(joined_verses, '[]'::json),
    'invited', '[]'::json
  );
END;
$$;
