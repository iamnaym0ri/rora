\pset footer off
BEGIN READ ONLY;
SELECT versetype, count(*) personas, count(*) FILTER (WHERE jsonb_typeof(acc_settings::jsonb->'verse_settings')='object') with_nested_verse_settings,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM verse_user_settings s WHERE s.user_id=vs.user_id AND s.verse_type=vs.versetype)) with_settings_row
FROM verse_sub_accounts vs GROUP BY 1 ORDER BY 2 DESC;
ROLLBACK;
