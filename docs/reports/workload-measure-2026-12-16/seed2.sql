SET session_replication_role = replica;
INSERT INTO verse_sub_accounts(user_id,versetype,profiledata,acc_settings,is_default,verse_id)
 SELECT DISTINCT p.user_id, CASE WHEN p.verse_type='aesthetics' THEN 'aesthetics' ELSE 'synthetic-verse-'||p.verse_id END,'{"name":"P"}'::jsonb,'{}'::jsonb,true,p.verse_id::bigint FROM rora_posts p WHERE p.scope='verse' AND NOT EXISTS(SELECT 1 FROM verse_sub_accounts s WHERE s.user_id=p.user_id AND s.verse_id=p.verse_id::bigint);
UPDATE rora_posts p SET verse_subaccount_id=s.id FROM verse_sub_accounts s WHERE p.scope='verse' AND s.user_id=p.user_id AND s.verse_id=p.verse_id::bigint;
SET session_replication_role = origin; ANALYZE;
