\pset footer off
BEGIN READ ONLY;
SELECT user_id, platform, source, status, last_report_status, (lower_bound IS NOT NULL) has_lower, (upper_bound IS NOT NULL) has_upper, coalesce(consent_status,'-') consent, age_range_source, to_char(observed_at,'YYYY-MM-DD') observed, revision
FROM account_age_signals WHERE user_id IN (28,30) ORDER BY 1,2;
SELECT platform, status, count(*) FROM account_age_signals GROUP BY 1,2 ORDER BY 1,2;
-- how many of the no-birthday accounts are dormant/deleted/restricted vs active
SELECT count(*) FILTER (WHERE deleted_at IS NULL) AS live_no_birthday FROM rora WHERE birth_date IS NULL AND birth_date_enc IS NULL;
ROLLBACK;
