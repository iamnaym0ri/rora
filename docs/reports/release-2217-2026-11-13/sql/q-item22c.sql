\pset footer off
BEGIN READ ONLY;
SELECT CASE WHEN last_login_at IS NULL THEN 'never recorded' ELSE to_char(last_login_at,'YYYY-MM') END AS last_login, count(*) AS no_birthday,
  count(*) FILTER (WHERE created_via IS NOT NULL) has_created_via
FROM rora WHERE birth_date IS NULL AND birth_date_enc IS NULL GROUP BY 1 ORDER BY 1;
SELECT coalesce(created_via,'null') created_via, count(*) FROM rora WHERE birth_date IS NULL AND birth_date_enc IS NULL GROUP BY 1;
SELECT to_char(min(created_at),'YYYY-MM-DD') first_with_birthday FROM rora WHERE birth_date IS NOT NULL OR birth_date_enc IS NOT NULL;
SELECT to_char(max(created_at),'YYYY-MM-DD') last_without_birthday FROM rora WHERE birth_date IS NULL AND birth_date_enc IS NULL;
ROLLBACK;
