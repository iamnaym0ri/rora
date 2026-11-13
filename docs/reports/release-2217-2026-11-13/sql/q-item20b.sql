\pset footer off
BEGIN READ ONLY;
SELECT left(md5('rora-2217|'||r.id),8) tag, to_char(r.created_at,'MM-DD HH24:MI') created, r.created_via,
  (SELECT count(*) FROM verse_sub_accounts vs WHERE vs.user_id=r.id) personas,
  (SELECT string_agg(vs.versetype||':'||coalesce(vs.verse_id::text,'NULL')||CASE WHEN vs.deactivated_at IS NOT NULL THEN ':deact' ELSE '' END||CASE WHEN vs.purged_at IS NOT NULL THEN ':purged' ELSE '' END, ',') FROM verse_sub_accounts vs WHERE vs.user_id=r.id) persona_shape,
  (SELECT string_agg(m.verse_id::text||':'||m.status||':'||CASE WHEN m.subaccount_id IS NULL THEN 'nosub' ELSE 'sub' END, ',') FROM verse_memberships m WHERE m.user_id=r.id) memberships,
  (SELECT count(*) FROM rora_comments c WHERE c.user_id=r.id) comments,
  (r.birth_date IS NOT NULL OR r.birth_date_enc IS NOT NULL) has_bday, r.is_minor
FROM rora r WHERE r.created_at > '2026-11-12 19:00+00' ORDER BY r.created_at;
ROLLBACK;
