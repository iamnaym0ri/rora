\pset footer off
BEGIN READ ONLY;
SELECT count(*) sessions, count(*) FILTER (WHERE sess::text LIKE '%"user"%') with_user_plain,
  count(*) FILTER (WHERE (sess->'user'->>'id') IS NOT NULL) with_user_id,
  min(expire)::date oldest_expiry, max(expire)::date newest_expiry FROM session;
WITH nb AS (SELECT id FROM rora WHERE birth_date IS NULL AND birth_date_enc IS NULL)
SELECT count(*) AS live_sessions_of_no_birthday_accounts FROM session s JOIN nb ON (s.sess->'user'->>'id') = nb.id::text WHERE s.expire > now();
SELECT min(accepted_at)::date first_legal_acceptance, count(DISTINCT user_id) accounts_accepted FROM legal_acceptance_events;
ROLLBACK;
