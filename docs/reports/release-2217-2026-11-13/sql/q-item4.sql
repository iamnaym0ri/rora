\pset footer off
BEGIN READ ONLY;
SELECT versetype, count(*) personas,
  count(*) FILTER (WHERE coalesce(profiledata::jsonb->>'pfp','')<>'') with_pfp,
  count(*) FILTER (WHERE coalesce(profiledata::jsonb->>'profile_picture','')<>'') with_profile_picture,
  count(*) FILTER (WHERE coalesce(profiledata::jsonb->>'avatar','')<>'') with_avatar
FROM verse_sub_accounts GROUP BY 1 ORDER BY 2 DESC;
-- shape of the stored pfp value (letters/digits masked)
SELECT regexp_replace(regexp_replace(left(profiledata::jsonb->>'pfp', 48), '[0-9a-f]{8,}', 'H', 'g'), '[0-9]+', 'N', 'g') AS pfp_shape, count(*)
FROM verse_sub_accounts WHERE coalesce(profiledata::jsonb->>'pfp','')<>'' GROUP BY 1 ORDER BY 2 DESC LIMIT 15;
-- users with more than one persona (the RPC picks the newest when no verse type is passed)
SELECT count(*) AS users_with_multiple_personas FROM (SELECT user_id FROM verse_sub_accounts GROUP BY 1 HAVING count(*)>1) x;
SELECT jsonb_object_keys(profiledata::jsonb) k, count(*) FROM verse_sub_accounts GROUP BY 1 ORDER BY 2 DESC LIMIT 30;
ROLLBACK;
