\pset footer off
BEGIN READ ONLY;
WITH nb AS (SELECT id FROM rora WHERE birth_date IS NULL AND birth_date_enc IS NULL)
SELECT
 (SELECT count(DISTINCT u.user_id) FROM account_usage_sessions u JOIN nb ON nb.id=u.user_id) AS with_usage_beat,
 (SELECT to_char(max(u.last_beat_at),'YYYY-MM-DD') FROM account_usage_sessions u JOIN nb ON nb.id=u.user_id) AS latest_beat,
 (SELECT count(*) FROM account_usage_sessions) AS usage_rows_all,
 (SELECT to_char(min(last_beat_at),'YYYY-MM-DD') FROM account_usage_sessions) AS oldest_beat_kept;
ROLLBACK;
