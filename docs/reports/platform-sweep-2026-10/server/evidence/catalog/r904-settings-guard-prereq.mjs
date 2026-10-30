// PS-AGE-API-904 R1 (iMac #1377), prerequisites (read-only, 30 Oct): what guards the teen's settings document, so
// migration 13 can write the parent's values in the controls transaction. Catalog definitions, names and counts only;
// never a row value.
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => [
  await q("settings_triggers", `SELECT t.tgname, p.proname, t.tgenabled FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
     WHERE t.tgrelid = 'public.rora_main_settings'::regclass AND NOT t.tgisinternal ORDER BY 1`),
  await q("settings_columns", `SELECT a.attname, format_type(a.atttypid, a.atttypmod) AS type FROM pg_attribute a
     WHERE a.attrelid = 'public.rora_main_settings'::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`),
  await q("settings_fks", `SELECT conname, confrelid::regclass::text AS references, confdeltype FROM pg_constraint
     WHERE conrelid = 'public.rora_main_settings'::regclass AND contype = 'f' ORDER BY 1`),
  await q("privacy_choices_columns", `SELECT a.attname, format_type(a.atttypid, a.atttypmod) AS type FROM pg_attribute a
     WHERE a.attrelid = to_regclass('public.privacy_choices') AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`),
  await q("privacy_choices_constraints", `SELECT conname, contype, pg_get_constraintdef(oid) AS def FROM pg_constraint
     WHERE conrelid = to_regclass('public.privacy_choices') ORDER BY 1`),
  await q("privacy_choices_sources", "SELECT source, count(*) AS n FROM public.privacy_choices GROUP BY 1 ORDER BY 1"),
  await q("guard_functions", `SELECT p.proname, md5(pg_get_functiondef(p.oid)) AS def_md5, pg_get_functiondef(p.oid) AS def FROM pg_proc p
     JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'
     AND p.proname IN ('guard_age_settings_v1', 'protective_settings_v1', 'protective_age_v1', 'save_main_settings_choices_v1', 'reapply_age_privacy_v1') ORDER BY 1`),
  await q("rora_birthday_triggers", `SELECT t.tgname, p.proname FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
     WHERE t.tgrelid = 'public.rora'::regclass AND NOT t.tgisinternal AND p.proname LIKE '%age%' ORDER BY 1`),
  await q("guard_functions_2", `SELECT p.proname, md5(pg_get_functiondef(p.oid)) AS def_md5, pg_get_functiondef(p.oid) AS def FROM pg_proc p
     JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'
     AND p.proname IN ('protective_age_v2', 'queue_learning_cleanup_v1') ORDER BY 1`),
  await q("child_safety_hold_fn", `SELECT to_regprocedure('public.account_child_safety_hold_v1(bigint)') IS NOT NULL AS present`),
  await q("media_reference_columns", `SELECT a.attname, format_type(a.atttypid, a.atttypmod) AS type FROM pg_attribute a
     WHERE a.attrelid = 'public.media_storage_references'::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`),
  await q("media_reference_indexes", "SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'media_storage_references' ORDER BY 1"),
  await q("rora_fk_cascades_to_settings_tables", `SELECT conrelid::regclass::text AS tbl, conname, confdeltype FROM pg_constraint
     WHERE contype = 'f' AND confrelid = 'public.rora'::regclass AND conrelid::regclass::text IN ('rora_main_settings', 'privacy_choices', 'user_profiles') ORDER BY 1`),
  await q("parent_tables_present", `SELECT to_regclass('public.parent_links') IS NOT NULL AS links, to_regclass('public.parent_link_controls') IS NOT NULL AS controls`),
]);
console.log(JSON.stringify(out, null, 1));
