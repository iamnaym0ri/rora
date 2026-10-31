// Read-only (PLATFORM-SWEEP §1.3): prerequisites for migration 18 (CS-3, reported DM conversations preserved;
// phase3-round3.md §12). Column names and types, constraints, grants and counts only; no row values.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const cols = (t) => `SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name='${t}' ORDER BY ordinal_position`;
const out = await withReadOnly(async (q) => ({
  mainMessages: await q("main_messages columns", cols("main_messages")),
  mainThreads: await q("main_message_threads columns", cols("main_message_threads")),
  mainParticipants: await q("main_message_participants columns", cols("main_message_participants")),
  dmMessages: await q("dm_messages columns", cols("dm_messages")),
  dmThreads: await q("dm_threads columns", cols("dm_threads")),
  dmMembers: await q("dm_members columns", cols("dm_members")),
  evidence: await q("evidence columns 18 reads", `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='child_safety_known_content_evidence'
    AND column_name IN ('evidence_id','case_reference','detected_at','uploader_user_id','surface','conversation_id','verse_id','vendor_test','preserve_until') ORDER BY 1`),
  cases: await q("child_safety_cases columns", cols("child_safety_cases")),
  caseSubjectCheck: await q("child_safety_cases subject_type check", `SELECT conname, pg_get_constraintdef(oid) d FROM pg_constraint WHERE conrelid='public.child_safety_cases'::regclass AND contype='c'`),
  reportReasonCheck: await q("content_reports reason/subject checks", `SELECT conname FROM pg_constraint WHERE conrelid='public.content_reports'::regclass AND contype='c' ORDER BY 1`),
  triggers: await q("existing triggers on content_reports and evidence", `SELECT tgrelid::regclass::text tbl, tgname FROM pg_trigger WHERE NOT tgisinternal AND tgrelid IN ('public.content_reports'::regclass, 'public.child_safety_known_content_evidence'::regclass) ORDER BY 1,2`),
  nameFree: await q("new names unused", `SELECT to_regclass('public.child_safety_preserved_conversations') a, to_regclass('public.child_safety_preserved_messages') b,
    to_regprocedure('public.preserve_child_safety_conversation_v1(text,uuid,uuid,text,text,bigint,timestamptz)') c`),
  counts: await q("rows (counts)", `SELECT (SELECT count(*) FROM public.content_reports WHERE reason_code='csam')::int csam_reports,
    (SELECT count(*) FROM public.content_reports WHERE reason_code='csam' AND subject_type IN ('main_dm_message','verse_dm_message'))::int csam_dm_reports,
    (SELECT count(*) FROM public.child_safety_known_content_evidence WHERE NOT vendor_test)::int evidence_rows,
    (SELECT count(*) FROM public.child_safety_cases)::int cases,
    (SELECT count(*) FROM public.main_messages)::int main_messages, (SELECT count(*) FROM public.dm_messages)::int dm_messages`),
}));
fs.writeFileSync(new URL("./cs3-dm-preservation-prereq-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
