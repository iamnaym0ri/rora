// Read-only (PLATFORM-SWEEP §1.3): prerequisites for migration 15 (CS-1 chunk 2a, scan parts).
// Function definitions are reported as md5 only; columns and names only; counts only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const fn = (name) => `SELECT p.proname, pg_get_function_identity_arguments(p.oid) args, p.prosecdef,
    md5(replace(pg_get_functiondef(p.oid), chr(13), '')) md5
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='${name}' ORDER BY 2`;
const out = await withReadOnly(async (q) => ({
  builder: await q("media_safety_build_admission_v1 definition md5", fn("media_safety_build_admission_v1")),
  classFn: await q("media_safety_media_class_v1 definition md5", fn("media_safety_media_class_v1")),
  capsFn: await q("media_safety_required_capabilities_v1 definition md5", fn("media_safety_required_capabilities_v1")),
  builderCallers: await q("functions that call the builder (names only)", `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prokind='f' AND p.proname <> 'media_safety_build_admission_v1' AND position('media_safety_build_admission_v1' in pg_get_functiondef(p.oid)) > 0 ORDER BY 1`),
  namesFree: await q("new names unused", `SELECT to_regclass('public.media_scan_part_sets') sets, to_regclass('public.media_scan_parts') parts,
    to_regprocedure('public.register_media_scan_parts_v1(bigint,text,text,text,jsonb)') reg`),
  stageColumns: await q("media_upload_stages columns", `SELECT column_name, data_type, is_nullable FROM information_schema.columns
    WHERE table_schema='public' AND table_name='media_upload_stages' ORDER BY ordinal_position`),
  chStageColumns: await q("channel_hub_attachment_stages columns", `SELECT column_name, data_type, is_nullable FROM information_schema.columns
    WHERE table_schema='public' AND table_name='channel_hub_attachment_stages' ORDER BY ordinal_position`),
  stageGrants: await q("media_upload_stages grants", `SELECT grantee, string_agg(privilege_type, ',' ORDER BY privilege_type) privs
    FROM information_schema.role_table_grants WHERE table_schema='public' AND table_name='media_upload_stages' GROUP BY grantee ORDER BY 1`),
  reserveFn: await q("reserve/finish stage functions", `SELECT p.proname, pg_get_function_identity_arguments(p.oid) args FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname IN ('reserve_media_upload_v1','finish_media_upload_v1','claim_expired_media_uploads_v1','complete_expired_media_upload_v1') ORDER BY 1`),
  pdfAdmissions: await q("PDF admissions by state (counts)", `SELECT a.state, count(*)::int n FROM media_admissions a
    WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(a.objects) o WHERE o->>'class' IN ('pdf','audio')) GROUP BY 1 ORDER BY 1`),
}));
fs.writeFileSync(new URL("./cs1-parts-prereq-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
