// PS-AGE-API-904 R1 follow-up (iMac #1387, read-only, 30 Oct): the null-expectation settings save. How many settings
// documents carry no timestamp (the save cannot fence those), whether the save function's text carries CR line ends,
// and which other functions write rora_main_settings. Counts and definitions only; never a row value.
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => [
  await q("settings_rows", "SELECT count(*) AS rows, count(*) FILTER (WHERE updated_at IS NULL) AS without_timestamp FROM public.rora_main_settings"),
  await q("save_fn_shape", `SELECT md5(pg_get_functiondef(p.oid)) AS def_md5, md5(replace(pg_get_functiondef(p.oid), chr(13), '')) AS def_md5_lf,
     position(chr(13) IN pg_get_functiondef(p.oid)) > 0 AS has_cr FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'save_main_settings_choices_v1'`),
  await q("settings_writers", `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.prokind IN ('f', 'p') AND pg_get_functiondef(p.oid) ~* '(update|insert into)[[:space:]]+(public\\.)?rora_main_settings' ORDER BY 1`),
  await q("save_fn_grants", `SELECT r.rolname, has_function_privilege(r.rolname, 'public.save_main_settings_choices_v1(bigint, jsonb, timestamptz, text[])', 'EXECUTE') AS can
     FROM pg_roles r WHERE r.rolname IN ('service_role', 'anon', 'authenticated') ORDER BY 1`),
]);
console.log(JSON.stringify(out, null, 1));
