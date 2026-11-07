// Round 2.2.6 (PLATFORM-SWEEP r4) read-only catalog prerequisites, audit role only.
// Names, types, constraint text and aggregate counts; no row values.
// S-01 call_events.event_type accepts 'call_media'?  S-06 verse_outreach_drafts.created_by_user_id shape.
// S-03 child_safety_cases / child_safety_report_submissions columns and checks.  S-02 storage bucket names/flags.
import fs from "node:fs";
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = "1";
const { withReadOnly } = await import("../catalog/ro-client.mjs");
const cols = (t) => `SELECT a.attname col, format_type(a.atttypid,a.atttypmod) type, a.attnotnull notnull, pg_get_expr(d.adbin,d.adrelid) dflt
  FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
  WHERE a.attrelid='public.${t}'::regclass AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum`;
const cons = (t) => `SELECT conname, contype, pg_get_constraintdef(oid) def FROM pg_constraint WHERE conrelid='public.${t}'::regclass ORDER BY conname`;
const out = await withReadOnly(async (q) => ({
  callEventsCols: await q("call_events columns", cols("call_events")),
  callEventsCons: await q("call_events constraints", cons("call_events")),
  callEventsTriggers: await q("call_events triggers", `SELECT tgname, pg_get_triggerdef(oid) def FROM pg_trigger WHERE tgrelid='public.call_events'::regclass AND NOT tgisinternal`),
  callEventTypeEnum: await q("event_type enum labels if enum", `SELECT t.typname, array_agg(e.enumlabel ORDER BY e.enumsortorder) labels FROM pg_attribute a JOIN pg_type t ON t.oid=a.atttypid JOIN pg_enum e ON e.enumtypid=t.oid WHERE a.attrelid='public.call_events'::regclass AND a.attname='event_type' GROUP BY t.typname`),
  outreachCols: await q("verse_outreach_drafts columns", cols("verse_outreach_drafts")),
  outreachFks: await q("verse_outreach_drafts FKs", `SELECT conname, pg_get_constraintdef(oid) def FROM pg_constraint WHERE conrelid='public.verse_outreach_drafts'::regclass AND contype='f'`),
  outreachCreatorCount: await q("outreach drafts with a creator (count)", `SELECT sweep_audit.row_count('verse_outreach_drafts') n`),
  casesCols: await q("child_safety_cases columns", cols("child_safety_cases")),
  casesCons: await q("child_safety_cases constraints", cons("child_safety_cases")),
  subsCols: await q("child_safety_report_submissions columns", cols("child_safety_report_submissions")),
  subsCons: await q("child_safety_report_submissions constraints", cons("child_safety_report_submissions")),
  subsCount: await q("report submissions (count)", `SELECT sweep_audit.row_count('child_safety_report_submissions') n`),
  evidenceCols: await q("known_content_evidence columns", cols("known_content_evidence")),
  buckets: await q("storage bucket names and public flag", `SELECT id, public FROM storage.buckets ORDER BY id`),
  csFunctions: await q("child-safety report functions", `SELECT p.proname, pg_get_function_identity_arguments(p.oid) args, md5(pg_get_functiondef(p.oid)) md5 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND (p.proname LIKE '%child_safety_report%' OR p.proname LIKE 'record_known_content_match%') ORDER BY 1,2`),
}));
fs.writeFileSync(new URL("./catalog-prereq-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? `${v.rowCount} rows` : `ERR ${v.code} ${v.message}`);
console.log("identity", out.identity, out.sessionRole, "readOnly", out.readOnly);
