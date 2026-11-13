\pset footer off
BEGIN READ ONLY;
SELECT verse_id, is_predefined, template_key, visibility, status FROM verses WHERE verse_id IN (1,2,3,4) ORDER BY 1;
SELECT coalesce(verse_id::text,'NULL') persona_verse_id, count(*) personas,
  count(*) FILTER (WHERE deactivated_at IS NULL AND purged_at IS NULL) active,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM verse_memberships m WHERE m.user_id=vs.user_id AND m.verse_id=1 AND m.status='active')) with_active_membership_v1,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM verse_memberships m WHERE m.user_id=vs.user_id AND m.verse_id=1 AND m.status='active' AND m.subaccount_id=vs.id)) membership_linked
FROM verse_sub_accounts vs WHERE versetype='aesthetics' GROUP BY 1;
SELECT coalesce(verse_id::text,'NULL') post_verse_label, scope, count(*) FROM rora_posts WHERE verse_type='aesthetics' GROUP BY 1,2 ORDER BY 3 DESC;
ROLLBACK;
