\pset footer off
BEGIN READ ONLY;
WITH nb AS (SELECT id FROM rora WHERE birth_date IS NULL AND birth_date_enc IS NULL)
SELECT to_char(date_trunc('month', e.accepted_at),'YYYY-MM') AS month, count(DISTINCT e.user_id) AS no_birthday_accounts_accepting
FROM legal_acceptance_events e JOIN nb ON nb.id=e.user_id GROUP BY 1 ORDER BY 1;
ROLLBACK;
