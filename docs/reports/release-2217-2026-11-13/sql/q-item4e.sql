\pset footer off
BEGIN READ ONLY;
WITH c AS (
  SELECT c.id, c.user_id, c.created_at, p.verse_type,
    (SELECT vs.profiledata::jsonb->>'pfp' FROM verse_sub_accounts vs WHERE vs.user_id=c.user_id AND vs.versetype=p.verse_type ORDER BY vs.id DESC LIMIT 1) pfp
  FROM rora_comments c JOIN rora_posts p ON p.id=c.post_id WHERE p.verse_type='aesthetics')
SELECT CASE WHEN created_at > now()-interval '2 days' THEN 'last 2 days' ELSE 'older' END AS window,
  CASE WHEN coalesce(pfp,'')='' THEN 'empty' WHEN pfp LIKE 'https://tsghhaohnxlbdsrawsbc.supabase.co/%' THEN 'legacy-storage (dead host)'
       WHEN pfp LIKE 'https://api.rorasocial.com/media/%' THEN 'gateway' WHEN pfp LIKE 'https://i.pinimg.com/%' THEN 'pinterest' ELSE 'other' END AS author_pfp,
  count(*) comments, count(DISTINCT user_id) authors
FROM c GROUP BY 1,2 ORDER BY 1,2;
-- Main profile picture of those authors (what the client could fall back to)
SELECT count(DISTINCT c.user_id) FILTER (WHERE coalesce(up.profile_picture,'')<>'') authors_with_main_pfp, count(DISTINCT c.user_id) authors
FROM rora_comments c JOIN rora_posts p ON p.id=c.post_id LEFT JOIN user_profiles up ON up.user_id=c.user_id WHERE p.verse_type='aesthetics' AND c.created_at > now()-interval '2 days';
ROLLBACK;
