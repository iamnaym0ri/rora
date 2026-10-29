// Read-only (BEGIN TRANSACTION READ ONLY): PS-SAFE-API-002 review fix (iMac,
// bd51af75). Prerequisites for migration 08 (the missing-job anti-join): the
// key column types and indexes of the two tables, the new function name being
// free, and the size of the held set. Names, types and counts only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  columns: await q("key columns of moderation_subject_state and moderation_media_jobs",
    `SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns
      WHERE table_schema='public' AND table_name IN ('moderation_subject_state','moderation_media_jobs')
        AND column_name IN ('subject_type','subject_id','decision_state','metadata') ORDER BY 1,2`),
  indexes: await q("indexes on the two tables (names and definitions)",
    `SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname='public'
      AND tablename IN ('moderation_subject_state','moderation_media_jobs') ORDER BY 1,2`),
  functionFree: await q("held_subjects_missing_media_jobs_v1 does not exist yet",
    `SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname='held_subjects_missing_media_jobs_v1'`),
  heldSet: await q("gate-held subjects needing a media check: total and without any job (counts only)",
    `SELECT count(*)::int held,
            count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM moderation_media_jobs j
              WHERE j.subject_type=s.subject_type AND j.subject_id=s.subject_id))::int missing
       FROM moderation_subject_state s
      WHERE s.decision_state='pending_review' AND s.metadata->'publicationGate'->'checks'->'media'->>'required'='true'`),
}));
fs.writeFileSync(new URL("./r002-missing-jobs-prereq-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.result, null, 1));
