\set ON_ERROR_STOP on
-- REFINEMENT #2956 catch-up prune: only rows past each table's stated window. One transaction per batch of
-- at most 1000 rows (COMMIT inside the DO block), the cutoff repeated on the delete. No other table is touched.
select 'before', name, (xpath('/row/c/text()', query_to_xml(format('select count(*) c from public.%I', name), false, true, '')))[1]::text total,
 (xpath('/row/c/text()', query_to_xml(format('select count(*) c from public.%I where %I < now() - make_interval(days=>%s)', name, col, days), false, true, '')))[1]::text past_window,
 (xpath('/row/c/text()', query_to_xml(format('select min(%I) c from public.%I', col, name), false, true, '')))[1]::text oldest
from (values ('friend_activity_events','created_at',14),('user_verse_activity_events','created_at',14),
 ('verse_classification_tripwire','timestamp',60),('verse_taste_update_tripwire','timestamp',60),('verse_feed_score_tripwire','timestamp',60),
 ('verse_tracker_tripwire','timestamp',60),('verse_explore_engagement_tripwire','timestamp',60)) t(name,col,days);
DO $$
DECLARE t record; n bigint; total bigint; batches int;
BEGIN
  FOR t IN SELECT * FROM (VALUES ('friend_activity_events','created_at',14),('user_verse_activity_events','created_at',14),
    ('verse_classification_tripwire','timestamp',60),('verse_taste_update_tripwire','timestamp',60),
    ('verse_feed_score_tripwire','timestamp',60),('verse_tracker_tripwire','timestamp',60),('verse_explore_engagement_tripwire','timestamp',60)) v(name,col,days)
  LOOP
    total := 0; batches := 0;
    LOOP
      EXECUTE format('WITH b AS (SELECT id FROM public.%1$I WHERE %2$I < now() - make_interval(days=>%3$s) ORDER BY %2$I LIMIT 1000)
        DELETE FROM public.%1$I x USING b WHERE x.id = b.id AND x.%2$I < now() - make_interval(days=>%3$s)', t.name, t.col, t.days);
      GET DIAGNOSTICS n = ROW_COUNT;
      COMMIT;
      total := total + n; batches := batches + 1;
      EXIT WHEN n < 1000 OR batches >= 100;
    END LOOP;
    RAISE NOTICE 'pruned % window=%d deleted=% batches=%', t.name, t.days, total, batches;
  END LOOP;
END $$;
select 'after', name, (xpath('/row/c/text()', query_to_xml(format('select count(*) c from public.%I', name), false, true, '')))[1]::text total,
 (xpath('/row/c/text()', query_to_xml(format('select count(*) c from public.%I where %I < now() - make_interval(days=>%s)', name, col, days), false, true, '')))[1]::text past_window,
 (xpath('/row/c/text()', query_to_xml(format('select min(%I) c from public.%I', col, name), false, true, '')))[1]::text oldest,
 now() - make_interval(days=>days) cutoff
from (values ('friend_activity_events','created_at',14),('user_verse_activity_events','created_at',14),
 ('verse_classification_tripwire','timestamp',60),('verse_taste_update_tripwire','timestamp',60),('verse_feed_score_tripwire','timestamp',60),
 ('verse_tracker_tripwire','timestamp',60),('verse_explore_engagement_tripwire','timestamp',60)) t(name,col,days);
