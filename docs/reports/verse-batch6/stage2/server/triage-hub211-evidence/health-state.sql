-- Hub 211 triage, CP10-IOS-HEALTH-STATE-01 (read-only): health rollups per Verse and 24h heartbeat coverage.
SELECT 'rollups cols', true, string_agg(column_name, ',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_schema='public' AND table_name='verse_operational_rollups';
SELECT 'verse ' || v || ' whole-verse health hour rows', true,
  (SELECT count(*) || ' rows; newest bucket ' || coalesce(max(bucket_start)::text, 'none') || '; last 24h ' || count(*) FILTER (WHERE bucket_start >= now() - interval '24 hours') || '; metric keys ' || count(DISTINCT metric_key)
     FROM public.verse_operational_rollups WHERE verse_id = v AND metric_family = 'health' AND bucket_kind = 'hour'
      AND coalesce(coordinate_kind, 'verse') = 'verse' AND coalesce(coordinate_key, 'all') = 'all')
  FROM unnest(ARRAY[211, 213, 215]) AS v;
SELECT 'heartbeat slots covered in the 24h before 19:48:46Z', true, count(DISTINCT date_trunc('minute', tick_at)) || ' of 288 expected; first ' || coalesce(min(tick_at)::text, 'none') FROM public.platform_heartbeats WHERE tick_at >= timestamptz '2026-10-27 19:48:46+00' - interval '24 hours' AND tick_at < timestamptz '2026-10-27 19:48:46+00';
SELECT 'heartbeat slots covered in the 24h before now', true, count(DISTINCT date_trunc('minute', tick_at)) || ' of 288 expected; first ' || coalesce(min(tick_at)::text, 'none') || '; newest ' || coalesce(max(tick_at)::text, 'none') FROM public.platform_heartbeats WHERE tick_at >= now() - interval '24 hours';
SELECT 'heartbeat ticks since 18:00Z today: gaps over 5 min', true, coalesce(string_agg(prev::text || ' -> ' || tick::text, '; '), 'none') FROM (SELECT DISTINCT tick_at tick, lag(tick_at) OVER (ORDER BY tick_at) prev FROM (SELECT DISTINCT tick_at FROM public.platform_heartbeats WHERE tick_at >= '2026-10-27 18:00+00') d) g WHERE tick - prev > interval '5 minutes';
SELECT 'newest heartbeat before today', true, coalesce(max(tick_at)::text, 'none') FROM public.platform_heartbeats WHERE tick_at < '2026-10-27 18:00+00';
