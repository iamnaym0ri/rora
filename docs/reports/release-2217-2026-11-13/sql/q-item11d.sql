\pset footer off
BEGIN READ ONLY;
SELECT p.proname, position('verse_sub_accounts' in pg_get_functiondef(p.oid))>0 AS handles_persona, position('verse_profile' in pg_get_functiondef(p.oid))>0 AS names_verse_profile
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('media_safety_release_v1','media_safety_install_slot_v1','media_safety_apply_automated_decision_v1','admit_slot_media_v1') ORDER BY 1;
SELECT conname, position('verse_profile' in pg_get_constraintdef(oid))>0 names_verse_profile FROM pg_constraint WHERE conrelid='public.media_admissions'::regclass AND contype='c' ORDER BY 1;
ROLLBACK;
