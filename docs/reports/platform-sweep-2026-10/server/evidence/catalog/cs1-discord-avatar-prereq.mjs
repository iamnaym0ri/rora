// Read-only (PLATFORM-SWEEP §1.3): prerequisites for migration 16 (CS-1, the Discord connector avatar
// imported through admission). Function definitions as md5 only; columns and names; counts only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const fn = (name) => `SELECT p.proname, pg_get_function_identity_arguments(p.oid) args, p.prosecdef,
    md5(replace(pg_get_functiondef(p.oid), chr(13), '')) md5
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='${name}' AND p.prokind='f' ORDER BY 2`;
const out = await withReadOnly(async (q) => ({
  slotCheck: await q("media_safety_slot_target_check_v1 md5", fn("media_safety_slot_target_check_v1")),
  installSlot: await q("media_safety_install_slot_v1 md5", fn("media_safety_install_slot_v1")),
  setPath: await q("media_safety_jsonb_set_path_v1 present", fn("media_safety_jsonb_set_path_v1")),
  slotCheckCallers: await q("functions that call the slot target check (names only)", `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prokind='f' AND p.proname <> 'media_safety_slot_target_check_v1' AND position('media_safety_slot_target_check_v1' in pg_get_functiondef(p.oid)) > 0 ORDER BY 1`),
  connectorColumns: await q("user_connectors columns", `SELECT column_name, data_type, is_nullable FROM information_schema.columns
    WHERE table_schema='public' AND table_name='user_connectors' ORDER BY ordinal_position`),
  connectorGrants: await q("user_connectors grants", `SELECT grantee, string_agg(privilege_type, ',' ORDER BY privilege_type) privs
    FROM information_schema.role_table_grants WHERE table_schema='public' AND table_name='user_connectors' GROUP BY grantee ORDER BY 1`),
  connectorTriggers: await q("user_connectors triggers (names only)", `SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.user_connectors'::regclass AND NOT tgisinternal ORDER BY 1`),
  discordCounts: await q("Discord connectors (counts only)", `SELECT count(*)::int connectors,
      count(*) FILTER (WHERE metadata #>> '{identity,avatar}' IS NOT NULL)::int with_hotlinked_avatar
    FROM public.user_connectors WHERE connector_key = 'discord'`),
  admissionsBySubject: await q("open user_profile slot admissions on user_connectors (count)", `SELECT count(*)::int n FROM public.media_admissions
    WHERE subject_type = 'user_profile' AND pending_target ->> 'table' = 'user_connectors'`),
}));
fs.writeFileSync(new URL("./cs1-discord-avatar-prereq-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
