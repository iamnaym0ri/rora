\pset footer off
BEGIN READ ONLY;
SELECT subject_type, state, count(*), to_char(max(admitted_at),'MM-DD HH24:MI') latest FROM media_admissions GROUP BY 1,2 ORDER BY 1,2;
ROLLBACK;
