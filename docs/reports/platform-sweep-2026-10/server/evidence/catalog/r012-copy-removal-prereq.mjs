// PS-SAFE-API-012 copy removal, prerequisites (read-only, 30 Oct): where an object's admission hash lives, how objects
// map back to content, and the coverage of both. Names and counts only; never a key, hash or row value.
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => [
  await q("reference_trigger_tables", `SELECT c.relname AS table_name FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
     WHERE t.tgname = 'media_reference_index' AND NOT t.tgisinternal ORDER BY 1`),
  await q("references_by_source", "SELECT source_table, active, count(*) AS n FROM public.media_storage_references GROUP BY 1, 2 ORDER BY 1, 2"),
  await q("owned_objects", `SELECT count(*) FILTER (WHERE o.deleted_at IS NULL) AS live, count(*) FILTER (WHERE o.deleted_at IS NULL AND o.provenance = 'upload') AS live_uploads,
     count(*) FILTER (WHERE o.deleted_at IS NULL AND EXISTS (SELECT 1 FROM public.media_upload_stages s WHERE s.object_id = o.id AND s.sha256 IS NOT NULL)) AS live_with_stage_hash,
     count(*) FILTER (WHERE o.deleted_at IS NULL AND o.provenance = 'upload' AND NOT EXISTS (SELECT 1 FROM public.media_upload_stages s WHERE s.object_id = o.id)) AS live_uploads_without_stage
     FROM public.owned_media_objects o`),
  await q("owned_by_provenance", `SELECT CASE WHEN provenance LIKE '{%' THEN 'json:' || coalesce(provenance::jsonb->>'kind', '?') ELSE provenance END AS provenance_kind,
     count(*) FILTER (WHERE deleted_at IS NULL) AS live FROM public.owned_media_objects GROUP BY 1 ORDER BY 1`),
  await q("stage_hash_shape", `SELECT count(*) AS stages, count(*) FILTER (WHERE object_id IS NOT NULL) AS with_object,
     count(*) FILTER (WHERE sha256 ~ '^[0-9a-f]{64}$') AS hex_hash, count(DISTINCT object_id) AS distinct_objects FROM public.media_upload_stages`),
  await q("stage_status", "SELECT status, count(*) AS n FROM public.media_upload_stages GROUP BY 1 ORDER BY 1"),
  await q("stage_indexes", "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'media_upload_stages' ORDER BY 1"),
  await q("channel_hub_attachments", `SELECT count(*) AS n, count(*) FILTER (WHERE sha256 ~ '^[0-9a-f]{64}$') AS hashed FROM public.channel_hub_message_attachments`),
  await q("channel_hub_attachment_columns", `SELECT a.attname FROM pg_attribute a WHERE a.attrelid = 'public.channel_hub_message_attachments'::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`),
  await q("takedown_table_present", "SELECT to_regclass('public.takedown_requests') IS NOT NULL AS present"),
]);
console.log(JSON.stringify(out, null, 1));
