\pset footer off
BEGIN READ ONLY;
SELECT count(*) AS accounts,
  count(*) FILTER (WHERE birth_date IS NULL AND birth_date_enc IS NULL) AS no_birthday_on_record,
  count(*) FILTER (WHERE (birth_date IS NOT NULL OR birth_date_enc IS NOT NULL) AND is_minor IS TRUE) AS birthday_16_17,
  count(*) FILTER (WHERE birth_date_enc IS NOT NULL AND age_band IS NULL AND birth_date IS NULL) AS sealed_without_band,
  count(*) FILTER (WHERE eligibility_review_required IS TRUE) AS held,
  count(*) FILTER (WHERE id IN (28,30) AND birth_date IS NULL AND birth_date_enc IS NULL) AS of_28_30_no_birthday
FROM rora;
SELECT id, (birth_date IS NOT NULL OR birth_date_enc IS NOT NULL) AS birthday_on_record, coalesce(is_minor::text,'null') AS is_minor_flag,
  (age_band IS NOT NULL) AS has_band, eligibility_review_required AS held,
  (SELECT count(*) FROM account_age_signals s WHERE s.user_id=r.id) AS store_signals,
  (SELECT count(*) FROM account_age_signals s WHERE s.user_id=r.id AND s.status='verification_required') AS verif_required,
  (SELECT count(*) FROM account_age_signals s WHERE s.user_id=r.id AND s.status='shared' AND coalesce(s.upper_bound,99)<18) AS minor_band_signal,
  to_char(created_at,'YYYY-MM') AS created
FROM rora r WHERE id IN (28,30) ORDER BY id;
SELECT count(*) AS accounts_with_signal,
  count(*) FILTER (WHERE status='verification_required') AS verification_required,
  count(*) FILTER (WHERE status='shared' AND coalesce(upper_bound,99)<18) AS minor_band,
  count(*) FILTER (WHERE status IN ('declined','unavailable','error')) AS no_answer
FROM account_age_signals;
-- no-birthday accounts by creation month and by whether they sign in with a provider
SELECT to_char(r.created_at,'YYYY-MM') AS month, count(*) AS no_birthday,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM oauth_identities o WHERE o.user_id=r.id)) AS with_provider_link
FROM rora r WHERE birth_date IS NULL AND birth_date_enc IS NULL GROUP BY 1 ORDER BY 1;
ROLLBACK;
