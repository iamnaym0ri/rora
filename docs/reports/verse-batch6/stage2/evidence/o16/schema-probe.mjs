import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const TABLES = ["verses","verse_recipe_instances","platform_heartbeats","platform_probe_observations","verse_operational_events","verse_operational_rollups",
  "verse_resources","verse_owner_audit_events","verse_engagement_settings","verse_memberships","verse_moderation_reports","verse_channel_access_requests",
  "verse_chat_channel_grants","verse_channel_grants","media_admissions","moderation_media_jobs","rora_posts","verse_resource_links","verse_sub_accounts"];
const out = await withReadOnly(async (q) => ({
  columns: await q("columns", `SELECT table_name, string_agg(column_name || ':' || data_type, ', ' ORDER BY ordinal_position) cols
    FROM information_schema.columns WHERE table_schema='public' AND table_name = ANY($1) GROUP BY 1 ORDER BY 1`, [TABLES]),
  designTables: await q("design", `SELECT table_name FROM information_schema.tables WHERE table_schema='public'
    AND (table_name ILIKE '%design%' OR table_name ILIKE '%studio%' OR table_name ILIKE '%binding%') ORDER BY 1`),
  measureColumns: await q("measures", `SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='public'
    AND (column_name ILIKE '%view%' OR column_name ILIKE '%apprecia%' OR column_name ILIKE '%save%' OR column_name ILIKE '%like_count%')
    ORDER BY 1, 2`),
}));
fs.writeFileSync("/tmp/b6s2r2/o16/schema.json", JSON.stringify(out, null, 1));
console.log("readOnly:", out.readOnly, "at", out.startedAt);
for (const r of out.result.columns.rows || []) console.log(r.table_name, "::", r.cols.slice(0, 600));
console.log("missing:", ["verses"].length && (await import("node:fs")).default ? (out.result.columns.rows ? TABLES.filter((t) => !out.result.columns.rows.some((r) => r.table_name === t)) : out.result.columns) : "");
console.log("design/studio/binding tables:", (out.result.designTables.rows || []).map((r) => r.table_name).join(", "));
console.log("measure-like columns:", (out.result.measureColumns.rows || []).map((r) => `${r.table_name}.${r.column_name}`).join(", "));
