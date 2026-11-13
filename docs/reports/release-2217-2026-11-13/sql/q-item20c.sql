\pset footer off
BEGIN READ ONLY;
SELECT p.scope, p.verse_type, coalesce(p.verse_id::text,'NULL') verse_label, p.post_type,
  coalesce(p.metadata->>'allowComments','(unset)') allow_comments, coalesce(p.visibility::text,'NULL') visibility,
  (SELECT vs.versetype||':'||coalesce(vs.verse_id::text,'NULL') FROM verse_sub_accounts vs WHERE vs.id=p.verse_subaccount_id) author_persona,
  (p.user_id = (SELECT user_id FROM verse_sub_accounts WHERE versetype='aesthetics' ORDER BY id LIMIT 0)) dummy,
  (SELECT count(*) FROM rora_comments c WHERE c.post_id=p.id) comments,
  (SELECT username='rora' FROM rora WHERE id=p.user_id) by_brand,
  (SELECT count(*) FROM moderation_subject_state m WHERE m.subject_type='post' AND m.subject_id=p.id::text AND m.visibility_state<>'visible') moderated
FROM rora_posts p WHERE p.id=:post;
ROLLBACK;
