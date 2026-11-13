\pset footer off
BEGIN READ ONLY;
SELECT count(*) personas,
 count(s.user_id) with_settings_row,
 count(*) FILTER (WHERE s.user_id IS NOT NULL AND coalesce(s.settings->'profile'->>'username','')='') settings_without_username,
 count(*) FILTER (WHERE coalesce(s.settings->'profile'->>'username','')<>'' AND lower(s.settings->'profile'->>'username')<>lower(coalesce(vs.profiledata::jsonb->>'username',''))) username_mismatch,
 count(*) FILTER (WHERE coalesce(s.settings->'profile'->>'displayName','')<>'' AND s.settings->'profile'->>'displayName'<>coalesce(vs.profiledata::jsonb->>'displayName',vs.profiledata::jsonb->>'name','')) displayname_mismatch,
 count(*) FILTER (WHERE coalesce(s.settings->'profile'->>'pfp','')<>coalesce(vs.profiledata::jsonb->>'pfp','') AND s.user_id IS NOT NULL) pfp_mismatch,
 count(*) FILTER (WHERE coalesce(s.settings->'profile'->>'banner','')<>coalesce(vs.profiledata::jsonb->>'banner','') AND s.user_id IS NOT NULL) banner_mismatch
FROM verse_sub_accounts vs LEFT JOIN verse_user_settings s ON s.user_id=vs.user_id AND s.verse_type=vs.versetype
WHERE vs.versetype='aesthetics' AND vs.deactivated_at IS NULL;
-- verse_profile admissions by state
SELECT state, count(*), to_char(max(admitted_at),'MM-DD HH24:MI') latest FROM media_admissions WHERE subject_type='verse_profile' GROUP BY 1 ORDER BY 2 DESC;
ROLLBACK;
